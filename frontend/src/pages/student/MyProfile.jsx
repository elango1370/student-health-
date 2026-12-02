import { useEffect, useState } from 'react';
import { Loader2, Lock } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { studentApi } from '../../services/endpoints';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { AsyncView, Badge, Field, InfoRow, PageHeader, fmtDate } from '../../components/ui';

export default function MyProfile() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => studentApi.profile(), []);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const s = data?.student;
    if (s) setForm({ name: s.name || '', phone: s.phone || '', address: s.address || '', ecName: s.emergencyContact?.name || '', ecPhone: s.emergencyContact?.phone || '', ecRelation: s.emergencyContact?.relation || '' });
  }, [data]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await studentApi.updateProfile({
        name: form.name, phone: form.phone, address: form.address,
        emergencyContact: { name: form.ecName, phone: form.ecPhone, relation: form.ecRelation },
      });
      toast.success('Profile updated.');
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const s = data?.student;
  return (
    <>
      <PageHeader title="My profile" subtitle="Update your contact details. Medical fields are managed by your doctor." />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {s && form && (
          <div className="grid gap-6 lg:grid-cols-3">
            <section className="card p-5">
              <div className="mb-4 flex items-center gap-2"><h2 className="font-bold">Locked details</h2><Lock className="h-4 w-4 text-slate-400" /></div>
              <dl className="space-y-3">
                <InfoRow label="Student ID" value={<Badge tone="teal">{s.studentId}</Badge>} />
                <InfoRow label="Email" value={s.email} />
                <InfoRow label="Department" value={s.department} />
                <InfoRow label="Date of birth" value={s.dateOfBirth && fmtDate(s.dateOfBirth)} />
                <InfoRow label="Blood group" value={s.bloodGroup} />
                <InfoRow label="Assigned doctor" value={s.assignedDoctor?.name} />
              </dl>
            </section>
            <form onSubmit={save} className="card space-y-4 p-5 lg:col-span-2">
              <h2 className="font-bold">Personal information</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name"><input className="input" required maxLength={100} value={form.name} onChange={set('name')} /></Field>
                <Field label="Phone"><input className="input" type="tel" maxLength={30} value={form.phone} onChange={set('phone')} /></Field>
              </div>
              <Field label="Address"><textarea className="input" rows={2} maxLength={300} value={form.address} onChange={set('address')} /></Field>
              <h3 className="pt-2 text-sm font-bold">Emergency contact</h3>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Name"><input className="input" maxLength={100} value={form.ecName} onChange={set('ecName')} /></Field>
                <Field label="Phone"><input className="input" type="tel" maxLength={30} value={form.ecPhone} onChange={set('ecPhone')} /></Field>
                <Field label="Relationship"><input className="input" maxLength={50} value={form.ecRelation} onChange={set('ecRelation')} /></Field>
              </div>
              <div className="flex justify-end"><button className="btn-primary" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Save changes</button></div>
            </form>
          </div>
        )}
      </AsyncView>
    </>
  );
}
