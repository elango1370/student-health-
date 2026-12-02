import { useState } from 'react';
import { Loader2, Plus, Stethoscope } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { adminApi } from '../../services/endpoints';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { AsyncView, Badge, EmptyState, Field, Modal, PageHeader, Table } from '../../components/ui';

const EMPTY = { name: '', email: '', password: '', specialization: '', department: '', phone: '' };

function DoctorForm({ editing, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(editing ? { name: editing.name, specialization: editing.specialization || '', department: editing.department || '', phone: editing.phone || '' } : EMPTY);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ''));
      if (editing) await adminApi.updateDoctor(editing.doctorId, payload);
      else await adminApi.createDoctor(payload);
      toast.success(editing ? 'Doctor updated.' : 'Doctor account created.');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Full name"><input className="input" required maxLength={100} value={form.name} onChange={set('name')} /></Field>
      {!editing && (
        <>
          <Field label="Email"><input className="input" type="email" required value={form.email} onChange={set('email')} /></Field>
          <Field label="Temporary password" hint="At least 8 characters with a letter and a number. Share it securely."><input className="input" type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={form.password} onChange={set('password')} /></Field>
        </>
      )}
      <Field label="Specialization"><input className="input" maxLength={100} placeholder="General Physician" value={form.specialization} onChange={set('specialization')} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Department"><input className="input" maxLength={100} value={form.department} onChange={set('department')} /></Field>
        <Field label="Phone"><input className="input" type="tel" maxLength={30} value={form.phone} onChange={set('phone')} /></Field>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} {editing ? 'Save changes' : 'Create doctor'}</button>
      </div>
    </form>
  );
}

export default function DoctorManagement() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => adminApi.doctors(), []);
  const [modal, setModal] = useState(null); // null | { editing: doctor | null }
  const [busyId, setBusyId] = useState(null);
  const doctors = data?.doctors || [];

  const toggle = async (d) => {
    setBusyId(d._id);
    try {
      await adminApi.setUserStatus(d.user._id, !d.user.isActive);
      toast.success(`${d.name} ${d.user.isActive ? 'disabled' : 'enabled'}.`);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <PageHeader title="Doctor management" subtitle="Create doctor accounts and keep their details current."
        actions={<button className="btn-primary" onClick={() => setModal({ editing: null })}><Plus className="h-4 w-4" /> Add doctor</button>} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {doctors.length === 0 ? (
          <div className="card"><EmptyState icon={Stethoscope} title="No doctors yet" message="Create a doctor account so students can be assigned to someone." action={<button className="btn-primary" onClick={() => setModal({ editing: null })}>Add doctor</button>} /></div>
        ) : (
          <Table headers={['Doctor ID', 'Name', 'Specialization', 'Department', 'Students', 'Status', 'Actions']}>
            {doctors.map((d) => (
              <tr key={d._id}>
                <td className="td"><Badge tone="blue">{d.doctorId}</Badge></td>
                <td className="td font-medium text-slate-900">{d.name}<div className="text-xs font-normal text-slate-500">{d.email}</div></td>
                <td className="td">{d.specialization || '-'}</td>
                <td className="td">{d.department || '-'}</td>
                <td className="td">{d.studentCount}</td>
                <td className="td"><Badge tone={d.user?.isActive ? 'green' : 'slate'}>{d.user?.isActive ? 'active' : 'disabled'}</Badge></td>
                <td className="td whitespace-nowrap">
                  <div className="flex gap-2">
                    <button className="btn-secondary btn-sm" onClick={() => setModal({ editing: d })}>Edit</button>
                    <button className="btn-secondary btn-sm" disabled={busyId === d._id} onClick={() => toggle(d)}>{d.user?.isActive ? 'Disable' : 'Enable'}</button>
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </AsyncView>
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.editing ? `Edit ${modal.editing.name}` : 'Add doctor'}>
        {modal && <DoctorForm editing={modal.editing} onClose={() => setModal(null)} onSaved={reload} />}
      </Modal>
    </>
  );
}
