require('dotenv').config();
const express = require('express');
const session = require('express-session');
const mongoose = require('mongoose');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'hader-secret-change-me-1234567890123456',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 1000*60*60*12 }
}));

// --- DB ---
let useMongo = false;
let Event, Registration;
const mem = { events: [], regs: [] };

if (process.env.MONGODB_URI) {
  mongoose.connect(process.env.MONGODB_URI).then(() => {
    useMongo = true;
    console.log('MongoDB connected');
  }).catch(e => console.log('Mongo fallback', e.message));
  const EventSchema = new mongoose.Schema({
    title: String, description: String, date: Date,
    location: String, capacity: Number, createdAt: { type: Date, default: Date.now }
  });
  const RegSchema = new mongoose.Schema({
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
    name: String, email: String, phone: String, code: { type: String, unique: true },
    createdAt: { type: Date, default: Date.now }
  });
  Event = mongoose.model('Event', EventSchema);
  Registration = mongoose.model('Registration', RegSchema);
}

// Seed demo events if empty (memory mode)
function seed() {
  if (mem.events.length === 0) {
    const d1 = new Date(); d1.setDate(d1.getDate() + 3);
    const d2 = new Date(); d2.setDate(d2.getDate() + 7);
    mem.events.push(
      { _id: '1', title: 'ورشة أساسيات البرمجة', description: 'ورشة للمبتدئين هتتعلم فيها أساسيات البرمجة وبناء أول موقع.', date: d1, location: 'الغردقة - مركز شباب', capacity: 20, createdAt: new Date() },
      { _id: '2', title: 'ميت أب رواد الأعمال', description: 'لقاء لرواد الأعمال لتبادل الأفكار والخبرات', location: 'الغردقة - كافيه', capacity: 30, date: d2, createdAt: new Date() },
{ _id: '3', title: 'ورشة اللغة الإنجليزية للمبتدئين', description: 'محادثة ونطق وكلمات أساسية للمبتدئين', location: 'الغردقة - مكتبة مصر العامة', capacity: 25, date: d2, createdAt: new Date() }
); 
}
  } 
seed();

async function getEvents() {
  if (useMongo) return await Event.find().sort({ date: 1 });
  return mem.events;
}
async function getEvent(id) {
  if (useMongo) return await Event.findById(id);
  return mem.events.find(e => String(e._id) === String(id));
}
function genCode() { return 'HD-' + Math.random().toString(36).slice(2, 8).toUpperCase(); }

// --- Public APIs ---
app.get('/api/events', async (req, res) => {
  const events = await getEvents();
  const out = [];
  for (const e of events) {
    const count = useMongo ? await Registration.countDocuments({ eventId: e._id }) : mem.regs.filter(r => String(r.eventId) === String(e._id)).length;
    out.push({ ...e.toObject?.() || e, registered: count, remaining: e.capacity - count });
  }
  res.json(out);
});

app.get('/api/events/:id', async (req, res) => {
  const e = await getEvent(req.params.id);
  if (!e) return res.status(404).json({ error: 'الفعالية غير موجودة' });
  const count = useMongo ? await Registration.countDocuments({ eventId: e._id }) : mem.regs.filter(r => String(r.eventId) === String(e._id)).length;
  res.json({ ...e.toObject?.() || e, registered: count, remaining: e.capacity - count });
});

// R1,R2,R3,R4 - Registration
app.post('/api/events/:id/register', async (req, res) => {
  const { name, email, phone } = req.body;
  // R4 Server Validation
  if (!name || name.trim().length < 2) return res.status(400).json({ error: 'الاسم مطلوب' });
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'الايميل غير صحيح' });
  if (!phone || phone.trim().length < 9) return res.status(400).json({ error: 'رقم الموبايل غير صحيح' });

  const e = await getEvent(req.params.id);
  if (!e) return res.status(404).json({ error: 'الفعالية غير موجودة' });

  // R3 Past date
  if (new Date(e.date) < new Date()) return res.status(400).json({ error: 'لا يمكن التسجيل، تاريخ الفعالية فات' });

  const count = useMongo ? await Registration.countDocuments({ eventId: e._id }) : mem.regs.filter(r => String(r.eventId) === String(e._id)).length;
  // R1 Capacity
  if (count >= e.capacity) return res.status(400).json({ error: 'الأماكن خلصت في هذه الفعالية' });

  // R2 Duplicate email
  const exists = useMongo
    ? await Registration.findOne({ eventId: e._id, email: email.toLowerCase() })
    : mem.regs.find(r => String(r.eventId) === String(e._id) && r.email.toLowerCase() === email.toLowerCase());
  if (exists) return res.status(400).json({ error: 'هذا الايميل مسجل بالفعل في هذه الفعالية' });

  const code = genCode();
  if (useMongo) {
    await Registration.create({ eventId: e._id, name: name.trim(), email: email.toLowerCase(), phone: phone.trim(), code });
  } else {
    mem.regs.push({ _id: String(Date.now()), eventId: e._id, name: name.trim(), email: email.toLowerCase(), phone: phone.trim(), code, createdAt: new Date() });
  }
  res.json({ success: true, code, message: 'تم التسجيل بنجاح' });
});

// --- Admin Auth ---
function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) return next();
  return res.status(401).json({ error: 'غير مصرح، سجل دخول الأدمن أولاً' });
}

app.post('/api/admin/login', (req, res) => {
  const { password } = req.body;
  const correct = process.env.ADMIN_PASSWORD || 'admin123';
  if (password === correct) {
    req.session.isAdmin = true;
    return res.json({ success: true });
  }
  res.status(401).json({ error: 'الباسورد غلط' });
});

app.post('/api/admin/logout', (req, res) => {
  req.session.destroy(() => res.json({ success: true }));
});

app.get('/api/admin/check', (req, res) => res.json({ isAdmin: !!req.session.isAdmin }));

// --- Admin APIs ---
app.get('/api/admin/events', requireAdmin, async (req, res) => res.json(await getEvents()));
app.post('/api/admin/events', requireAdmin, async (req, res) => {
  const { title, description, date, location, capacity } = req.body;
  if (!title || !description || !date || !location || !capacity) return res.status(400).json({ error: 'كل الخانات مطلوبة' });
  if (useMongo) {
    const ev = await Event.create({ title, description, date, location, capacity: Number(capacity) });
    return res.json(ev);
  }
  const ev = { _id: String(Date.now()), title, description, date: new Date(date), location, capacity: Number(capacity), createdAt: new Date() };
  mem.events.push(ev);
  res.json(ev);
});

app.put('/api/admin/events/:id', requireAdmin, async (req, res) => {
  const { title, description, date, location, capacity } = req.body;
  if (useMongo) {
    const ev = await Event.findByIdAndUpdate(req.params.id, { title, description, date, location, capacity: Number(capacity) }, { new: true });
    return res.json(ev);
  }
  const ev = mem.events.find(e => String(e._id) === String(req.params.id));
  if (!ev) return res.status(404).json({ error: 'غير موجود' });
  Object.assign(ev, { title, description, date: new Date(date), location, capacity: Number(capacity) });
  res.json(ev);
});

app.delete('/api/admin/events/:id', requireAdmin, async (req, res) => {
  if (useMongo) {
    await Registration.deleteMany({ eventId: req.params.id });
    await Event.findByIdAndDelete(req.params.id);
    return res.json({ success: true });
  }
  mem.events = mem.events.filter(e => String(e._id) !== String(req.params.id));
  mem.regs = mem.regs.filter(r => String(r.eventId) !== String(req.params.id));
  res.json({ success: true });
});

app.get('/api/admin/events/:id/registrations', requireAdmin, async (req, res) => {
  if (useMongo) return res.json(await Registration.find({ eventId: req.params.id }).sort({ createdAt: -1 }));
  res.json(mem.regs.filter(r => String(r.eventId) === String(req.params.id)));
});

app.listen(PORT, () => console.log('Hader running on ' + PORT));
