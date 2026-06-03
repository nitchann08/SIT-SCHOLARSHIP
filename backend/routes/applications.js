const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const { applicationValidation } = require('../middleware/validate');
const { uploadPdf } = require('../middleware/upload');
const { validateApplicationDocuments } = require('../utils/documents');
const { fixThaiFilename } = require('../utils/encodingFix');

const parseDocuments = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
};

// POST upload PDF (Student, Admin, Committee, Professor)
router.post('/upload', authenticateToken, authorizeRoles('student', 'admin', 'committee', 'professor'), (req, res) => {
  uploadPdf.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || 'อัปโหลดไฟล์ไม่สำเร็จ' });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'กรุณาเลือกไฟล์ PDF' });
    }
    return res.status(201).json({
      filename: req.file.filename,
      originalName: req.file.originalname,
      url: `/api/uploads/applications/${req.file.filename}`,
      size: req.file.size,
    });
  });
});

// POST submit application (Student)
router.post('/', authenticateToken, authorizeRoles('student'), applicationValidation, async (req, res) => {
  const { scholarship_id, statement, family_income, additional_info, documents } = req.body;
  const docList = parseDocuments(documents);

  try {
    const [scholarships] = await pool.query(
      'SELECT status, required_documents FROM scholarships WHERE id = ?',
      [scholarship_id]
    );
    if (scholarships.length === 0) {
      return res.status(404).json({ message: 'ไม่พบทุนการศึกษานี้' });
    }
    if (scholarships[0].status !== 'open') {
      return res.status(400).json({ message: 'ทุนการศึกษานี้ไม่ได้เปิดรับสมัครในขณะนี้' });
    }

    const docCheck = validateApplicationDocuments(scholarships[0].required_documents, docList);
    if (!docCheck.valid) {
      return res.status(400).json({
        message: 'เอกสารแนบไม่ครบถ้วน กรุณาแนบ PDF ให้ครบตามรายการ',
        missingDocuments: docCheck.missing,
      });
    }

    const [existing] = await pool.query(
      'SELECT id FROM applications WHERE user_id = ? AND scholarship_id = ?',
      [req.user.id, scholarship_id]
    );
    if (existing.length > 0) {
      return res.status(400).json({ message: 'คุณได้สมัครทุนการศึกษานี้ไปแล้ว' });
    }

    const documentUrl = docList.length > 0 ? docList[0].url : null;

    const [result] = await pool.query(
      `INSERT INTO applications (user_id, scholarship_id, statement, family_income, additional_info, document_url, documents, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        req.user.id,
        scholarship_id,
        statement,
        family_income,
        additional_info || null,
        documentUrl,
        JSON.stringify(docList),
      ]
    );

    return res.status(201).json({ message: 'ส่งใบสมัครสำเร็จ', applicationId: result.insertId });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการส่งใบสมัคร' });
  }
});

router.get('/my', authenticateToken, authorizeRoles('student'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT a.*, s.name as scholarship_name, s.scholarship_type, s.category, s.application_end
       FROM applications a
       JOIN scholarships s ON a.scholarship_id = s.id
       WHERE a.user_id = ?
       ORDER BY a.submitted_at DESC`,
      [req.user.id]
    );
    rows.forEach(app => {
      if (app.documents) {
        app.documents = parseDocuments(app.documents).map(doc => ({
          ...doc,
          originalName: fixThaiFilename(doc.originalName)
        }));
      }
    });
    return res.json(rows);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการดึงข้อมูลใบสมัครของคุณ' });
  }
});

// GET all applications (Admin, Committee, Professor)
router.get('/', authenticateToken, authorizeRoles('admin', 'committee', 'professor'), async (req, res) => {
  const { status, scholarship_id } = req.query;
  let sql = `
    SELECT a.*,
           s.name as scholarship_name, s.scholarship_type, s.category,
           u.student_id, u.application_code, u.first_name, u.last_name, u.email, u.phone, u.department, u.year_of_study, u.gpa,
           reviewer.student_id as reviewer_student_id, reviewer.first_name as reviewer_first_name, reviewer.last_name as reviewer_last_name, reviewer.email as reviewer_email, reviewer.role as reviewer_role
    FROM applications a
    JOIN scholarships s ON a.scholarship_id = s.id
    JOIN users u ON a.user_id = u.id
    LEFT JOIN users reviewer ON a.reviewed_by = reviewer.id
  `;
  const params = [];
  const conditions = [];

  if (status) {
    conditions.push('a.status = ?');
    params.push(status);
  }
  if (scholarship_id) {
    conditions.push('a.scholarship_id = ?');
    params.push(scholarship_id);
  }

  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ');
  }

  sql += ' ORDER BY a.submitted_at DESC';

  try {
    const [rows] = await pool.query(sql, params);
    rows.forEach(app => {
      if (app.documents) {
        app.documents = parseDocuments(app.documents).map(doc => ({
          ...doc,
          originalName: fixThaiFilename(doc.originalName)
        }));
      }
    });
    return res.json(rows);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการดึงข้อมูลใบสมัครทั้งหมด' });
  }
});

router.get('/approval-history', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT a.id, a.status, a.admin_comment, a.reviewed_at,
              s.name as scholarship_name, s.scholarship_type,
              u.student_id, u.first_name, u.last_name, u.email, u.department,
              reviewer.first_name as reviewer_first_name, reviewer.last_name as reviewer_last_name
       FROM applications a
       JOIN scholarships s ON a.scholarship_id = s.id
       JOIN users u ON a.user_id = u.id
       LEFT JOIN users reviewer ON a.reviewed_by = reviewer.id
       WHERE a.status IN ('approved', 'rejected')
       ORDER BY a.reviewed_at DESC`
    );
    return res.json(rows);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการดึงประวัติการอนุมัติ' });
  }
});

router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT a.*,
             s.name as scholarship_name, s.scholarship_type, s.category, s.required_documents,
             u.student_id, u.application_code, u.first_name, u.last_name, u.email, u.phone, u.department, u.year_of_study, u.gpa
      FROM applications a
      JOIN scholarships s ON a.scholarship_id = s.id
      JOIN users u ON a.user_id = u.id
      WHERE a.id = ?`,
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'ไม่พบใบสมัครนี้' });
    }

    const application = rows[0];

    if (req.user.role === 'student' && application.user_id !== req.user.id) {
      return res.status(403).json({ message: 'คุณไม่มีสิทธิ์ดูรายละเอียดใบสมัครนี้' });
    }

    return res.json(application);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการดึงรายละเอียดใบสมัคร' });
  }
});

router.put('/:id', authenticateToken, authorizeRoles('student'), applicationValidation, async (req, res) => {
  const { statement, family_income, additional_info, documents } = req.body;
  const docList = parseDocuments(documents);

  try {
    const [existing] = await pool.query(
      `SELECT a.user_id, a.status, s.required_documents
       FROM applications a
       JOIN scholarships s ON a.scholarship_id = s.id
       WHERE a.id = ?`,
      [req.params.id]
    );
    if (existing.length === 0) {
      return res.status(404).json({ message: 'ไม่พบใบสมัครนี้' });
    }

    if (existing[0].user_id !== req.user.id) {
      return res.status(403).json({ message: 'คุณไม่มีสิทธิ์แก้ไขใบสมัครนี้' });
    }

    if (existing[0].status !== 'pending' && existing[0].status !== 'needs_correction') {
      return res.status(400).json({ message: 'ไม่สามารถแก้ไขใบสมัครที่อยู่ระหว่างการพิจารณาหรือพิจารณาเสร็จสิ้นแล้ว' });
    }

    const docCheck = validateApplicationDocuments(existing[0].required_documents, docList);
    if (!docCheck.valid) {
      return res.status(400).json({
        message: 'เอกสารแนบไม่ครบถ้วน',
        missingDocuments: docCheck.missing,
      });
    }

    const documentUrl = docList.length > 0 ? docList[0].url : null;

    const prevStatus = existing[0].status;
    const newStatus = prevStatus === 'needs_correction' ? 'pending' : prevStatus;
    const newComment = newStatus === 'pending' ? null : existing[0].admin_comment;

    await pool.query(
      `UPDATE applications
       SET statement = ?, family_income = ?, additional_info = ?, document_url = ?, documents = ?, status = ?, admin_comment = ?
       WHERE id = ?`,
      [statement, family_income, additional_info || null, documentUrl, JSON.stringify(docList), newStatus, newComment, req.params.id]
    );

    return res.json({ message: 'แก้ไขใบสมัครสำเร็จ' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการแก้ไขใบสมัคร' });
  }
});

router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const [existing] = await pool.query('SELECT user_id, status FROM applications WHERE id = ?', [req.params.id]);
    if (existing.length === 0) {
      return res.status(404).json({ message: 'ไม่พบใบสมัครนี้' });
    }

    if (req.user.role === 'student') {
      if (existing[0].user_id !== req.user.id) {
        return res.status(403).json({ message: 'คุณไม่มีสิทธิ์ยกเลิกใบสมัครนี้' });
      }
      if (existing[0].status !== 'pending' && existing[0].status !== 'needs_correction') {
        return res.status(400).json({ message: 'ไม่สามารถยกเลิกใบสมัครที่อยู่ระหว่างพิจารณาหรือได้รับการพิจารณาแล้ว' });
      }
    } else if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'เฉพาะผู้สมัครหรือผู้ดูแลระบบที่ยกเลิกใบสมัครได้' });
    }

    await pool.query('DELETE FROM applications WHERE id = ?', [req.params.id]);
    return res.json({ message: 'ลบใบสมัครสำเร็จ' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการยกเลิกใบสมัคร' });
  }
});

router.patch('/:id/review', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  const { status, admin_comment } = req.body;
  if (!['reviewing', 'approved', 'rejected'].includes(status)) {
    return res.status(400).json({ message: 'สถานะไม่ถูกต้อง' });
  }

  try {
    const [existing] = await pool.query('SELECT id FROM applications WHERE id = ?', [req.params.id]);
    if (existing.length === 0) {
      return res.status(404).json({ message: 'ไม่พบใบสมัครนี้' });
    }

    await pool.query(
      `UPDATE applications
       SET status = ?, admin_comment = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [status, admin_comment || null, req.user.id, req.params.id]
    );

    return res.json({ message: 'บันทึกการพิจารณาใบสมัครสำเร็จ' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการพิจารณาใบสมัคร' });
  }
});

// PATCH send to committee (Professor)
router.patch('/:id/send-to-committee', authenticateToken, authorizeRoles('professor'), async (req, res) => {
  const { admin_comment } = req.body;

  try {
    const [existing] = await pool.query('SELECT id, status FROM applications WHERE id = ?', [req.params.id]);
    if (existing.length === 0) {
      return res.status(404).json({ message: 'ไม่พบใบสมัครนี้' });
    }

    await pool.query(
      `UPDATE applications SET status = 'reviewing', admin_comment = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [admin_comment || null, req.user.id, req.params.id]
    );

    return res.json({ message: 'ส่งเรื่องไปหากรรมการเรียบร้อยแล้ว' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการส่งเรื่อง' });
  }
});

// PATCH confirm application (Committee, Professor - after uploading certificate)
router.patch('/:id/confirm', authenticateToken, authorizeRoles('committee', 'professor'), async (req, res) => {
  const { admin_comment } = req.body;

  try {
    const [existing] = await pool.query('SELECT id, certificate_url, status FROM applications WHERE id = ?', [req.params.id]);
    if (existing.length === 0) {
      return res.status(404).json({ message: 'ไม่พบใบสมัครนี้' });
    }

    if (!existing[0].certificate_url) {
      return res.status(400).json({ message: 'กรุณาอัปโหลดหนังสือรับรองก่อนยืนยัน' });
    }

    await pool.query(
      `UPDATE applications SET status = 'approved', admin_comment = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [admin_comment || null, req.user.id, req.params.id]
    );

    return res.json({ message: 'ยืนยันการสมัครสำเร็จ' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการยืนยัน' });
  }
});

// PATCH reject application (Committee, Professor)
router.patch('/:id/reject', authenticateToken, authorizeRoles('committee', 'professor'), async (req, res) => {
  const { admin_comment } = req.body;

  if (!admin_comment || admin_comment.trim() === '') {
    return res.status(400).json({ message: 'กรุณากรอกเหตุผลในการปฏิเสธ' });
  }

  try {
    const [existing] = await pool.query('SELECT id, status FROM applications WHERE id = ?', [req.params.id]);
    if (existing.length === 0) {
      return res.status(404).json({ message: 'ไม่พบใบสมัครนี้' });
    }

    await pool.query(
      `UPDATE applications SET status = 'rejected', admin_comment = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [admin_comment, req.user.id, req.params.id]
    );

    return res.json({ message: 'ปฏิเสธการสมัครสำเร็จ' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการปฏิเสธ' });
  }
});

// PATCH request correction (Professor) - แก้ไขข้อมูล
router.patch('/:id/request-correction', authenticateToken, authorizeRoles('professor'), async (req, res) => {
  const { admin_comment } = req.body;

  if (!admin_comment || admin_comment.trim() === '') {
    return res.status(400).json({ message: 'กรุณากรอกเหตุผลในการแจ้งแก้ไขข้อมูล' });
  }

  if (admin_comment.trim().length < 10) {
    return res.status(400).json({ message: 'กรุณากรอกเหตุผลอย่างน้อย 10 ตัวอักษร' });
  }

  try {
    const [existing] = await pool.query('SELECT id, status FROM applications WHERE id = ?', [req.params.id]);
    if (existing.length === 0) {
      return res.status(404).json({ message: 'ไม่พบใบสมัครนี้' });
    }

    await pool.query(
      `UPDATE applications SET status = 'needs_correction', admin_comment = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [admin_comment, req.user.id, req.params.id]
    );

    return res.json({ message: 'แจ้งแก้ไขข้อมูลสำเร็จ' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการแจ้งแก้ไขข้อมูล' });
  }
});

// PATCH update certificate URL (Committee, Professor, Admin)
router.patch('/:id/certificate', authenticateToken, authorizeRoles('admin', 'committee', 'professor'), async (req, res) => {
  const { certificate_url } = req.body;

  try {
    const [existing] = await pool.query('SELECT id FROM applications WHERE id = ?', [req.params.id]);
    if (existing.length === 0) {
      return res.status(404).json({ message: 'ไม่พบใบสมัครนี้' });
    }

    await pool.query(
      'UPDATE applications SET certificate_url = ? WHERE id = ?',
      [certificate_url, req.params.id]
    );

    return res.json({ message: 'บันทึกหนังสือรับรองสำเร็จ' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการบันทึก' });
  }
});

// PATCH update scholarship certificate URL (Committee only)
router.patch('/:id/scholarship-certificate', authenticateToken, authorizeRoles('committee'), async (req, res) => {
  const { scholarship_certificate_url } = req.body;

  try {
    const [existing] = await pool.query('SELECT id FROM applications WHERE id = ?', [req.params.id]);
    if (existing.length === 0) {
      return res.status(404).json({ message: 'ไม่พบใบสมัครนี้' });
    }

    await pool.query(
      'UPDATE applications SET scholarship_certificate_url = ? WHERE id = ?',
      [scholarship_certificate_url, req.params.id]
    );

    return res.json({ message: 'บันทึกหนังสือรับรองทุนสำเร็จ' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'เกิดข้อผิดพลาดในการบันทึก' });
  }
});

module.exports = router;