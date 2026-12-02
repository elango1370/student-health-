import { useState } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { appointmentApi, doctorApi } from '../../services/endpoints';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { AsyncView, Badge, EmptyState, Field, Modal, PageHeader, Table, fmtDateTime, statusTone } from '../../components/ui';

function NewAppointmentModal({ open, onClose, role, onCreated }) {
  const toast = useToast();
  const [form, setForm] = useState({ studentId: '', date: '', reason: '' });
  const [busy, setBusy] = useState(false);
  const students = useFetch(() => (role === 'doctor' && open ? doctorApi.students() : Promise.resolve({ data: { students: [] } })), [role, open]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = { date: new Date(form.date).toISOString(), reason: form.reason };
      if (role === 'doctor') payload.studentId = form.studentId;
      await appointmentApi.create(payload);
      toast.success('Appointment scheduled.');
      setForm({ studentId: '', date: '', reason: '' });
      onCreated();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={role === 'doctor' ? 'Schedule appointment' : 'Book appointment'}>
      <form onSubmit={submit} className="space-y-4">
        {role === 'student' && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Appointments are booked with your assigned doctor.</p>}
        {role === 'doctor' && (
          <Field label="Student">
            <select className="input" required value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })}>
              <option value="">Select a student</option>
              {(students.data?.students || []).map((s) => <option key={s.studentId} value={s.studentId}>{s.name} ({s.studentId})</option>)}
            </select>
          </Field>
        )}
        <Field label="Date and time"><input className="input" type="datetime-local" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
        <Field label="Reason for visit"><textarea className="input" rows={3} required maxLength={500} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{role === 'doctor' ? 'Schedule appointment' : 'Book appointment'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function AppointmentsPage({ role }) {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => appointmentApi.list(), []);
  const [modal, setModal] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const isDoctor = role === 'doctor';

  const setStatus = async (id, status) => {
    setBusyId(id);
    try {
      await appointmentApi.setStatus(id, status);
      toast.success(`Appointment ${status}.`);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const appts = data?.appointments || [];
  return (
    <>
      <PageHeader
        title="Appointments"
        subtitle={isDoctor ? 'Appointments with your assigned students.' : 'Your upcoming and past visits.'}
        actions={<button className="btn-primary" onClick={() => setModal(true)}><Plus className="h-4 w-4" /> {isDoctor ? 'Schedule appointment' : 'Book appointment'}</button>}
      />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {appts.length === 0 ? (
          <div className="card"><EmptyState icon={CalendarDays} title="No appointments yet" message={isDoctor ? 'Schedule a visit with one of your students.' : 'Book a visit with your assigned doctor.'} /></div>
        ) : (
          <Table headers={['When', isDoctor ? 'Student' : 'Doctor', 'Reason', 'Status', 'Actions']}>
            {appts.map((a) => (
              <tr key={a._id}>
                <td className="td whitespace-nowrap">{fmtDateTime(a.date)}</td>
                <td className="td">{isDoctor ? `${a.student?.name} (${a.student?.studentId})` : `${a.doctor?.name} · ${a.doctor?.specialization}`}</td>
                <td className="td max-w-xs">{a.reason}{a.notes && <div className="mt-1 text-xs text-slate-500">Note: {a.notes}</div>}</td>
                <td className="td"><Badge tone={statusTone(a.status)}>{a.status}</Badge></td>
                <td className="td whitespace-nowrap">
                  {a.status === 'scheduled' && (
                    <div className="flex gap-2">
                      {isDoctor && <button className="btn-secondary btn-sm" disabled={busyId === a._id} onClick={() => setStatus(a._id, 'completed')}>Mark completed</button>}
                      <button className="btn-secondary btn-sm" disabled={busyId === a._id} onClick={() => setStatus(a._id, 'cancelled')}>Cancel</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </AsyncView>
      <NewAppointmentModal open={modal} onClose={() => setModal(false)} role={role} onCreated={reload} />
    </>
  );
}
