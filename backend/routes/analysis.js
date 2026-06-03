const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const API_KEY = process.env.API_KEY;
const MODEL = 'gemini-flash-latest';

const callGemini = async (prompt) => {
  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

  const geminiResponse = await fetch(geminiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-goog-api-key': API_KEY
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }]
    })
  });

  if (!geminiResponse.ok) {
    const errText = await geminiResponse.text();
    console.error('Gemini API error:', geminiResponse.status, errText);
    throw new Error('AI connection error');
  }

  const geminiData = await geminiResponse.json();
  const responseText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text;
  return responseText;
};

// GET ranked applicants by scholarship type (Committee/Admin)
router.get('/analyze', authenticateToken, authorizeRoles('admin', 'committee'), async (req, res) => {
  const { scholarship_type } = req.query;

  if (!scholarship_type) {
    return res.status(400).json({ message: 'กรุณาระบุประเภททุน (scholarship_type)' });
  }

  try {
    // Get all open scholarships of this type
    const [scholarships] = await pool.query(
      "SELECT * FROM scholarships WHERE status = 'open' AND scholarship_type = ?",
      [scholarship_type]
    );

    if (scholarships.length === 0) {
      return res.json({ message: 'ไม่พบทุนประเภทนี้', scholarships: [] });
    }

    const results = [];

    for (const scholarship of scholarships) {
      // Get all applications for this scholarship (pending + reviewing)
      const [applications] = await pool.query(
        `SELECT a.*, u.student_id, u.first_name, u.last_name, u.email, u.department,
                u.year_of_study, u.gpa, u.father_income, u.mother_income
 FROM applications a
         JOIN users u ON a.user_id = u.id
         WHERE a.scholarship_id = ? AND a.status IN ('pending', 'reviewing')
         ORDER BY a.submitted_at DESC`,
        [scholarship.id]
      );

      if (applications.length === 0) {
        results.push({
          scholarship_id: scholarship.id,
          scholarship_name: scholarship.name,
          scholarship_type: scholarship.scholarship_type,
          max_recipients: scholarship.max_recipients,
          applicants: [],
          message: 'ไม่มีผู้สมัคร'
        });
        continue;
      }

      // Build prompt for Gemini
      const applicantList = applications.map((app, i) => {
        const totalIncome = (parseFloat(app.father_income) || 0) + (parseFloat(app.mother_income) || 0);
        return `Applicant ${i + 1}:
- ชื่อ: ${app.first_name} ${app.last_name}
- รหัสนักศึกษา: ${app.student_id}
- สาขา: ${app.department}
- ชั้นปี: ${app.year_of_study}
- GPAX: ${app.gpa}
- รายได้ครอบครัว/ปี: ${totalIncome.toLocaleString('th-TH')} บาท
- คำขอทุน: ${app.statement || 'ไม่มี'}
- รายได้ครอบครัว: ${app.family_income ? parseFloat(app.family_income).toLocaleString('th-TH') : 'ไม่ระบุ'} บาท`;
      }).join('\n\n');

      const eligibilityText = scholarship.eligibility || 'ไม่ระบุ';
      const benefitsText = scholarship.benefits || 'ไม่ระบุ';

      const promptText = `You are a scholarship selection committee advisor for SIT KMUTT.
You must analyze applicants and rank them by suitability for this scholarship.

SCHOLARSHIP INFO:
- ชื่อทุน: ${scholarship.name}
- คุณสมบัติผู้สมัคร: ${eligibilityText}
- สวัสดิการ: ${benefitsText}
- จำนวนรับสมัคร: ${scholarship.max_recipients || 'ไม่จำกัด'}

APPLICANTS:
${applicantList}

TASK:
Analyze and rank the applicants from most suitable to least suitable for this scholarship.
Consider: GPA, year of study, family income (lower income = higher priority for need-based scholarships), department match, and statement quality.
Return ONLY valid JSON array (no markdown, no explanation):
[
  {
    "applicant_id": application_id,
    "student_id": "student_id",
    "name": "full name",
    "rank": 1,
    "score": matching_score_0_to_100,
    "reasons": ["reason 1", "reason 2"]
  }
]`;

      let rankedApplicants = applications.map((app, idx) => ({
        applicant_id: app.id,
        student_id: app.student_id,
        name: `${app.first_name} ${app.last_name}`,
        rank: idx + 1,
        score: 50,
        reasons: ['รอการวิเคราะห์']
      }));

      try {
        const responseText = await callGemini(promptText);
        if (responseText) {
          const cleanedText = responseText.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
          const parsed = JSON.parse(cleanedText);
          if (Array.isArray(parsed) && parsed.length > 0) {
            rankedApplicants = parsed.map(p => ({
              applicant_id: p.applicant_id,
              student_id: p.student_id,
              name: p.name,
              rank: p.rank,
              score: p.score,
              reasons: p.reasons || []
            }));
          }
        }
      } catch (aiError) {
        console.error('Gemini error for scholarship', scholarship.id, ':', aiError.message);
      }

      results.push({
        scholarship_id: scholarship.id,
        scholarship_name: scholarship.name,
        scholarship_type: scholarship.scholarship_type,
        max_recipients: scholarship.max_recipients,
        applicants: rankedApplicants,
        total_applicants: applications.length
      });
    }

    return res.json(results);
  } catch (error) {
    console.error('Analyze error:', error.message);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการวิเคราะห์' });
  }
});

// GET all scholarship types with applicant counts
router.get('/summary', authenticateToken, authorizeRoles('admin', 'committee'), async (req, res) => {
  try {
    const [types] = await pool.query(`
      SELECT s.scholarship_type, s.name, s.id, s.max_recipients,
 COUNT(a.id) as applicant_count,
             SUM(CASE WHEN a.status IN ('pending', 'reviewing') THEN 1 ELSE 0 END) as pending_count
      FROM scholarships s
      LEFT JOIN applications a ON s.id = a.scholarship_id
      WHERE s.status = 'open'
      GROUP BY s.scholarship_type, s.name, s.id, s.max_recipients
      ORDER BY s.scholarship_type
    `);

    // Group by type
    const grouped = {};
    for (const row of types) {
      if (!grouped[row.scholarship_type]) {
        grouped[row.scholarship_type] = {
          scholarship_type: row.scholarship_type,
          scholarships: [],
          total_applicants: 0,
          total_pending: 0
        };
      }
      grouped[row.scholarship_type].scholarships.push({
        id: row.id,
        name: row.name,
        max_recipients: row.max_recipients,
        applicant_count: row.applicant_count,
        pending_count: row.pending_count
      });
      grouped[row.scholarship_type].total_applicants += row.applicant_count;
      grouped[row.scholarship_type].total_pending += row.pending_count;
    }

    return res.json(Object.values(grouped));
  } catch (error) {
    console.error('Summary error:', error.message);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาด' });
  }
});

module.exports = router;