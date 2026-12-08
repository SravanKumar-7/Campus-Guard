const express = require('express');
const { db } = require('../db');
const { mapQuestionPaper } = require('../serializers');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const rows = db
    .prepare('SELECT * FROM question_papers WHERE college_code = ? ORDER BY created_at DESC LIMIT 100')
    .all(collegeCode);
  return res.json({ questionPapers: rows.map(mapQuestionPaper) });
});

router.post('/', authenticate, (req, res) => {
  if (!['coordinator', 'admin'].includes(req.auth.role)) {
    return res.status(403).json({ error: 'Only Coordinators and Administration can upload materials to SmartLib' });
  }
  const { subjectCode, subjectName, department, semester, examYear, examType, docType, fileName, mimeType, fileSize, fileUrl, fileData, summaryTopics, questionsText } = req.body;
  if (!subjectCode || !subjectName || !department || !semester) {
    return res.status(400).json({ error: 'Subject code, subject name, branch, and semester are required' });
  }
  if (!fileData && !fileUrl) {
    return res.status(400).json({ error: 'Please attach a document file or provide a file URL' });
  }

  const collegeCode = req.auth.collegeCode || 'GFIT';
  let uploaderName = req.auth.role === 'admin' ? 'Administration' : 'Campus Coordinator';
  const uploaderSid = req.auth.staffId || req.auth.cid || 'ADMIN';
  if (req.auth.role === 'coordinator' && req.auth.staffId) {
    const stf = db.prepare('SELECT n FROM staff WHERE id = ?').get(req.auth.staffId);
    if (stf?.n) uploaderName = stf.n;
  }

  const questions = Array.isArray(req.body.questions)
    ? req.body.questions
    : String(questionsText || '')
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean);

  const now = Date.now();
  const id = `SM${now % 100000}`;

  db.prepare(
    `INSERT INTO question_papers (id, college_code, title, subject_code, subject_name, department, semester, exam_year, exam_type, doc_type, file_name, mime_type, file_size, file_url, file_data, uploaded_by, uploader_sid, summary_topics, questions_json, downloads, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    id,
    collegeCode,
    String(subjectName).trim(),
    String(subjectCode).trim().toUpperCase(),
    String(subjectName).trim(),
    String(department).trim().toUpperCase(),
    String(semester).trim(),
    String(examYear || new Date().getFullYear()).trim(),
    String(examType || docType || 'Semester').trim(),
    String(docType || 'Material PDF').trim(),
    String(fileName || `${String(subjectCode).trim().toUpperCase()}.pdf`).trim(),
    String(mimeType || 'application/pdf').trim(),
    Number(fileSize || 0),
    fileUrl ? String(fileUrl).trim() : null,
    fileData ? String(fileData) : null,
    uploaderName,
    uploaderSid,
    String(summaryTopics || '').trim(),
    JSON.stringify(questions),
    now
  );

  const row = db.prepare('SELECT * FROM question_papers WHERE id = ?').get(id);
  return res.status(201).json({ paper: mapQuestionPaper(row) });
});

router.delete('/:id', authenticate, (req, res) => {
  if (!['coordinator', 'admin'].includes(req.auth.role)) {
    return res.status(403).json({ error: 'Only Coordinators and Administration can remove SmartLib documents' });
  }
  const collegeCode = req.auth.collegeCode || 'GFIT';
  db.prepare('DELETE FROM question_papers WHERE id = ? AND college_code = ?').run(req.params.id, collegeCode);
  return res.json({ ok: true });
});

router.post('/:id/download', authenticate, (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const row = db.prepare('SELECT * FROM question_papers WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
  if (!row) return res.status(404).json({ error: 'Question paper not found' });
  db.prepare('UPDATE question_papers SET downloads = downloads + 1 WHERE id = ?').run(row.id);
  const updated = db.prepare('SELECT * FROM question_papers WHERE id = ?').get(row.id);
  return res.json({ paper: mapQuestionPaper(updated) });
});

router.post('/:id/flag-spam', authenticate, (req, res) => {
  const collegeCode = req.auth.collegeCode || 'GFIT';
  const row = db.prepare('SELECT * FROM question_papers WHERE id = ? AND college_code = ?').get(req.params.id, collegeCode);
  if (!row) return res.status(404).json({ error: 'Question paper not found' });
  const nextCount = (row.spam_reports || 0) + 1;
  db.prepare('UPDATE question_papers SET spam_reports = ? WHERE id = ?').run(nextCount, row.id);
  const now = Date.now();
  db.prepare(
    'INSERT INTO notifications (id, college_code, type, title, body, time, unread, target_role, target_id) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)'
  ).run(
    `NF_PYQ_${now}`,
    collegeCode,
    'Spam Flag',
    `PYQ ${row.subject_code} Flagged`,
    `${row.subject_name} flagged ${nextCount} time(s) for review.`,
    now,
    'admin',
    'admin'
  );
  const updated = db.prepare('SELECT * FROM question_papers WHERE id = ?').get(row.id);
  return res.json({ paper: mapQuestionPaper(updated) });
});

module.exports = router;
