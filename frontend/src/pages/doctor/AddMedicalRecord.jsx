import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { doctorApi, prescriptionApi } from '../../services/endpoints';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { AsyncView, Badge, Field, PageHeader } from '../../components/ui';

const BLOOD_GROUPS = ['Unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

// Each tab is described as data: its fields and how it is submitted.
const TABS = [
  { key: 'note', label: 'Note & diagnosis', fields: [
    { name: 'diagnosis', label: 'Diagnosis', max: 300 },
    { name: 'note', label: 'Medical note', type: 'textarea', required: true, max: 3000 },
  ], submit: (id, v) => doctorApi.addNote(id, v), done: 'Medical note added.' },
  { key: 'history', label: 'Medical history', fields: [
    { name: 'condition', label: 'Condition', required: true, max: 200 },
    { name: 'status', label: 'Status', type: 'select', options: ['active', 'chronic', 'resolved'] },
    { name: 'diagnosedOn', label: 'Diagnosed on', type: 'date' },
    { name: 'notes', label: 'Notes', type: 'textarea', max: 1000 },
  ], initial: { status: 'active' }, submit: (id, v) => doctorApi.addHistory(id, v), done: 'Medical history entry added.' },
  { key: 'rx', label: 'Prescription', fields: [
    { name: 'medication', label: 'Medication', required: true, max: 150 },
    { name: 'dosage', label: 'Dosage', required: true, max: 100, placeholder: 'e.g. 500 mg' },
    { name: 'frequency', label: 'Frequency', required: true, max: 100, placeholder: 'e.g. Twice daily' },
    { name: 'duration', label: 'Duration', max: 100, placeholder: 'e.g. 5 days' },
    { name: 'instructions', label: 'Instructions', type: 'textarea', max: 500 },
  ], submit: (id, v) => prescriptionApi.create({ studentId: id, ...v }), done: 'Prescription added.' },
  { key: 'vaccine', label: 'Vaccination', fields: [
    { name: 'vaccine', label: 'Vaccine', required: true, max: 150 },
    { name: 'dose', label: 'Dose', max: 50, placeholder: 'e.g. Dose 2' },
    { name: 'dateAdministered', label: 'Date given', type: 'date', required: true },
    { name: 'nextDueDate', label: 'Next due', type: 'date' },
    { name: 'notes', label: 'Notes', type: 'textarea', max: 500 },
  ], submit: (id, v) => doctorApi.addVaccination(id, v), done: 'Vaccination recorded.' },
  { key: 'profile', label: 'Blood group & allergies', fields: [
    { name: 'bloodGroup', label: 'Blood group', type: 'select', options: BLOOD_GROUPS },
    { name: 'allergies', label: 'Allergies', hint: 'Separate with commas.' },
  ], submit: (id, v) => doctorApi.updateHealthProfile(id, { bloodGroup: v.bloodGroup, allergies: (v.allergies || '').split(',').map((a) => a.trim()).filter(Boolean) }), done: 'Health profile updated.' },
];

function DynamicForm({ tab, studentId, initial, onSaved }) {
  const toast = useToast();
  const [values, setValues] = useState({ ...(tab.initial || {}), ...initial });
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const clean = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== ''));
      await tab.submit(studentId, clean);
      toast.success(tab.done);
      setValues({ ...(tab.initial || {}), ...(tab.key === 'profile' ? values : {}) });
      onSaved();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card space-y-4 p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        {tab.fields.map((f) => (
          <div key={f.name} className={f.type === 'textarea' || f.name === 'note' ? 'sm:col-span-2' : ''}>
            <Field label={f.label + (f.required ? ' *' : '')} hint={f.hint}>
              {f.type === 'textarea' ? (
                <textarea className="input" rows={4} required={f.required} maxLength={f.max} value={values[f.name] || ''} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} />
              ) : f.type === 'select' ? (
                <select className="input" value={values[f.name] || ''} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}>
                  {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (
                <input className="input" type={f.type || 'text'} required={f.required} maxLength={f.max} placeholder={f.placeholder} value={values[f.name] || ''} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} />
              )}
            </Field>
          </div>
        ))}
      </div>
      <div className="flex justify-end"><button className="btn-primary" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Save {tab.label.toLowerCase()}</button></div>
    </form>
  );
}

export default function AddMedicalRecord() {
  const { studentId } = useParams();
  const [tabKey, setTabKey] = useState('note');
  const { data, loading, error, reload } = useFetch(() => doctorApi.healthRecord(studentId), [studentId]);
  const tab = TABS.find((t) => t.key === tabKey);

  return (
    <>
      <Link to={`/doctor/students/${studentId}`} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:underline"><ArrowLeft className="h-4 w-4" /> Back to health record</Link>
      <PageHeader title="Add medical record" subtitle={data ? `${data.student.name} (${data.student.studentId})` : 'Loading student...'} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data && (
          <>
            <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
              {TABS.map((t) => (
                <button key={t.key} role="tab" aria-selected={t.key === tabKey} onClick={() => setTabKey(t.key)} className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition ${t.key === tabKey ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{t.label}</button>
              ))}
            </div>
            <DynamicForm
              key={tab.key}
              tab={tab}
              studentId={studentId}
              initial={tab.key === 'profile' ? { bloodGroup: data.student.bloodGroup, allergies: (data.student.allergies || []).join(', ') } : {}}
              onSaved={reload}
            />
            <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">Entries are saved under your name. <Badge tone="teal">{data.student.studentId}</Badge></p>
          </>
        )}
      </AsyncView>
    </>
  );
}
