/**
 * DEVELOPMENT ONLY. Wipes the app collections and inserts demo data.
 * Refuses to run when NODE_ENV=production.   Usage: npm run seed
 */
const mongoose = require('mongoose');
const { mongoUri, isProd } = require('../config/env');
const User = require('../models/User');
const Student = require('../models/Student');
const Doctor = require('../models/Doctor');
const HealthRecord = require('../models/HealthRecord');
const Prescription = require('../models/Prescription');
const Appointment = require('../models/Appointment');
const AuditLog = require('../models/AuditLog');
const Counter = require('../models/Counter');
const EmergencyAccess = require('../models/EmergencyAccess');

if (isProd) {
  console.error('Refusing to seed demo data when NODE_ENV=production.');
  process.exit(1);
}

// Override these to seed accounts with your own e-mail addresses.
const E = {
  admin: process.env.SEED_ADMIN_EMAIL || 'admin@school.test',
  doctor: process.env.SEED_DOCTOR_EMAIL || 'doctor@school.test',
  doctor2: process.env.SEED_DOCTOR2_EMAIL || 'doctor2@school.test',
  student: process.env.SEED_STUDENT_EMAIL || 'student@school.test',
  student2: process.env.SEED_STUDENT2_EMAIL || 'student2@school.test',
};
// Demo defaults are for local development only. Override them (SEED_*_PASSWORD) for anything reachable from the internet.
const PASSWORDS = {
  admin: process.env.SEED_ADMIN_PASSWORD || 'Admin@12345',
  doctor: process.env.SEED_DOCTOR_PASSWORD || 'Doctor@12345',
  student: process.env.SEED_STUDENT_PASSWORD || 'Student@12345',
};
const daysFromNow = (n) => new Date(Date.now() + n * 86400000);

(async () => {
  await mongoose.connect(mongoUri);
  console.log(`Seeding database "${mongoose.connection.name}" ...`);
  await Promise.all([User, Student, Doctor, HealthRecord, Prescription, Appointment, AuditLog, Counter, EmergencyAccess].map((m) => m.deleteMany({})));

  const mkUser = async (name, email, role, pw) => User.create({ name, email, role, passwordHash: await User.hashPassword(pw), isDemo: true });

  await mkUser('System Admin', E.admin, 'admin', PASSWORDS.admin);

  const mkDoctor = async (name, email, specialization, department) => {
    const user = await mkUser(name, email, 'doctor', PASSWORDS.doctor);
    return Doctor.create({ user: user._id, doctorId: await Counter.nextId('DOC'), name, email, specialization, department });
  };
  const doc1 = await mkDoctor('Dr. Priya Sharma', E.doctor, 'General Physician', 'Campus Health Centre');
  const doc2 = await mkDoctor('Dr. Arjun Mehta', E.doctor2, 'Dermatology', 'Campus Health Centre');

  const mkStudent = async (name, email, extra) => {
    const user = await mkUser(name, email, 'student', PASSWORDS.student);
    const student = await Student.create({ user: user._id, studentId: await Counter.nextId('STU'), name, email, ...extra });
    await HealthRecord.create({ student: student._id });
    return student;
  };

  const alice = await mkStudent('Alice Johnson', E.student, {
    dateOfBirth: new Date('2004-03-14'), gender: 'female', phone: '+91 90000 00001', department: 'Computer Science',
    address: '12 College Road, Chennai', bloodGroup: 'O+', allergies: ['Penicillin', 'Peanuts'],
    emergencyContact: { name: 'Mary Johnson', phone: '+91 90000 00099', relation: 'Mother' }, assignedDoctor: doc1._id,
  });
  const bob = await mkStudent('Bob Williams', E.student2, {
    dateOfBirth: new Date('2003-11-02'), gender: 'male', phone: '+91 90000 00002', department: 'Mechanical Engineering',
    bloodGroup: 'B+', allergies: ['Dust'], assignedDoctor: doc2._id,
  });

  await HealthRecord.updateOne({ student: alice._id }, {
    medicalHistory: [{ condition: 'Seasonal asthma', status: 'chronic', diagnosedOn: new Date('2015-06-01'), notes: 'Uses inhaler as needed.', doctor: doc1._id, doctorName: doc1.name }],
    notes: [{ note: 'Routine check-up. Vitals normal. Advised hydration and regular sleep.', diagnosis: 'Healthy', doctor: doc1._id, doctorName: doc1.name }],
    vaccinations: [
      { vaccine: 'Hepatitis B', dose: 'Dose 3', dateAdministered: new Date('2022-01-10'), doctor: doc1._id, doctorName: doc1.name },
      { vaccine: 'Tetanus booster', dose: 'Booster', dateAdministered: new Date('2023-08-21'), nextDueDate: daysFromNow(1800), doctor: doc1._id, doctorName: doc1.name },
    ],
  });
  await HealthRecord.updateOne({ student: bob._id }, {
    medicalHistory: [{ condition: 'Eczema', status: 'active', diagnosedOn: new Date('2020-02-11'), doctor: doc2._id, doctorName: doc2.name }],
    notes: [{ note: 'Confidential note for Bob. Alice must never see this.', diagnosis: 'Eczema flare-up', doctor: doc2._id, doctorName: doc2.name }],
  });

  await Prescription.create({
    student: alice._id, studentId: alice.studentId, studentName: alice.name, doctor: doc1._id, doctorName: doc1.name,
    medication: 'Salbutamol inhaler', dosage: '100 mcg', frequency: 'As needed', duration: '3 months', instructions: 'Max 2 puffs every 4 hours.',
  });
  await Appointment.create({ student: alice._id, doctor: doc1._id, date: daysFromNow(3), reason: 'Asthma review', createdBy: alice.user });

  console.log('\nSeed complete. Development credentials:');
  console.log(`  Admin    ${E.admin}  ${PASSWORDS.admin}`);
  console.log(`  Doctor   ${E.doctor}  ${PASSWORDS.doctor}   (${doc1.doctorId}, assigned: ${alice.studentId})`);
  console.log(`  Doctor   ${E.doctor2}  ${PASSWORDS.doctor}   (${doc2.doctorId}, assigned: ${bob.studentId})`);
  console.log(`  Student  ${E.student}  ${PASSWORDS.student}  (${alice.studentId})`);
  console.log(`  Student  ${E.student2}  ${PASSWORDS.student}  (${bob.studentId})`);
  await mongoose.disconnect();
})().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
