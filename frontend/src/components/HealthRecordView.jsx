import { Droplets, ShieldAlert } from 'lucide-react';
import { Badge, EmptyState, InfoRow, Table, fmtDate, fmtDateTime, statusTone } from './ui';

export function PrescriptionTable({ prescriptions, showStudent }) {
  if (!prescriptions.length) return <div className="card"><EmptyState title="No prescriptions yet" message="Prescriptions added by a doctor will appear here." /></div>;
  return (
    <Table headers={['Date', 'Medication', 'Dosage', 'Frequency', 'Duration', 'Instructions', showStudent ? 'Student' : 'Prescribed by']}>
      {prescriptions.map((p) => (
        <tr key={p._id}>
          <td className="td whitespace-nowrap">{fmtDate(p.createdAt)}</td>
          <td className="td font-medium text-slate-900">{p.medication}</td>
          <td className="td">{p.dosage}</td>
          <td className="td">{p.frequency}</td>
          <td className="td">{p.duration || '-'}</td>
          <td className="td max-w-xs">{p.instructions || '-'}</td>
          <td className="td whitespace-nowrap">{showStudent ? `${p.studentName} (${p.studentId})` : p.doctorName}</td>
        </tr>
      ))}
    </Table>
  );
}

export function VaccinationTable({ vaccinations }) {
  if (!vaccinations.length) return <div className="card"><EmptyState title="No vaccinations recorded" message="Vaccination records added by a doctor will appear here." /></div>;
  return (
    <Table headers={['Vaccine', 'Dose', 'Given on', 'Next due', 'Recorded by', 'Notes']}>
      {vaccinations.map((v) => (
        <tr key={v._id}>
          <td className="td font-medium text-slate-900">{v.vaccine}</td>
          <td className="td">{v.dose || '-'}</td>
          <td className="td whitespace-nowrap">{fmtDate(v.dateAdministered)}</td>
          <td className="td whitespace-nowrap">{fmtDate(v.nextDueDate)}</td>
          <td className="td">{v.doctorName || '-'}</td>
          <td className="td">{v.notes || '-'}</td>
        </tr>
      ))}
    </Table>
  );
}

function Section({ title, children }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

// Full health record, used by both the student ("My Health Record") and the doctor views.
export default function HealthRecordView({ record }) {
  const { student, medicalHistory, notes, vaccinations, prescriptions } = record;
  return (
    <>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card flex items-center gap-4 p-5">
          <div className="rounded-lg bg-rose-50 p-3 text-rose-700"><Droplets className="h-6 w-6" /></div>
          <div>
            <div className="text-sm text-slate-500">Blood group</div>
            <div className="text-2xl font-bold text-slate-900">{student.bloodGroup}</div>
          </div>
        </div>
        <div className="card p-5 md:col-span-2">
          <div className="mb-2 flex items-center gap-2 text-sm text-slate-500"><ShieldAlert className="h-4 w-4 text-amber-600" /> Allergies</div>
          {student.allergies?.length ? (
            <div className="flex flex-wrap gap-2">{student.allergies.map((a) => <Badge key={a} tone="amber">{a}</Badge>)}</div>
          ) : (
            <p className="text-sm text-slate-500">No allergies recorded.</p>
          )}
        </div>
      </div>

      <Section title="Medical history">
        {medicalHistory.length ? (
          <div className="card divide-y divide-slate-100">
            {medicalHistory.map((h) => (
              <div key={h._id} className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900">{h.condition}</span>
                  <Badge tone={statusTone(h.status)}>{h.status}</Badge>
                  {h.diagnosedOn && <span className="text-xs text-slate-500">Diagnosed {fmtDate(h.diagnosedOn)}</span>}
                </div>
                {h.notes && <p className="mt-1 text-sm">{h.notes}</p>}
                {h.doctorName && <p className="mt-1 text-xs text-slate-400">Added by {h.doctorName}</p>}
              </div>
            ))}
          </div>
        ) : (
          <div className="card"><EmptyState title="No medical history" message="Conditions recorded by a doctor will appear here." /></div>
        )}
      </Section>

      <Section title="Medical notes & diagnoses">
        {notes.length ? (
          <div className="space-y-3">
            {notes.map((n) => (
              <div key={n._id} className="card border-l-4 border-l-teal-600 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>{n.doctorName || 'Doctor'}</span>
                  <span>{fmtDateTime(n.createdAt)}</span>
                </div>
                {n.diagnosis && <div className="mt-2 text-sm font-semibold text-slate-900">Diagnosis: {n.diagnosis}</div>}
                <p className="mt-1 whitespace-pre-wrap text-sm">{n.note}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="card"><EmptyState title="No medical notes" message="Notes written by a doctor will appear here." /></div>
        )}
      </Section>

      <Section title="Vaccinations"><VaccinationTable vaccinations={vaccinations} /></Section>
      <Section title="Prescriptions"><PrescriptionTable prescriptions={prescriptions} /></Section>
    </>
  );
}

export function StudentSummary({ student }) {
  return (
    <div className="card mb-6 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">{student.name}</h2>
        <Badge tone="teal">{student.studentId}</Badge>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
        <InfoRow label="Email" value={student.email} />
        <InfoRow label="Department" value={student.department} />
        <InfoRow label="Date of birth" value={student.dateOfBirth && fmtDate(student.dateOfBirth)} />
        <InfoRow label="Gender" value={student.gender && <span className="capitalize">{student.gender}</span>} />
        <InfoRow label="Phone" value={student.phone} />
        <InfoRow label="Assigned doctor" value={student.assignedDoctor && `${student.assignedDoctor.name} (${student.assignedDoctor.specialization})`} />
        <InfoRow label="Emergency contact" value={student.emergencyContact?.name && `${student.emergencyContact.name} (${student.emergencyContact.relation || 'contact'}) ${student.emergencyContact.phone || ''}`} />
      </dl>
    </div>
  );
}
