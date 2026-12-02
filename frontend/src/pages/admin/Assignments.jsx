import { useState } from 'react';
import { UserCheck } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { adminApi } from '../../services/endpoints';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { AsyncView, Badge, EmptyState, PageHeader, Table } from '../../components/ui';

export default function Assignments() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(async () => {
    const [a, d] = await Promise.all([adminApi.assignments(), adminApi.doctors()]);
    return { data: { assignments: a.data.assignments, doctors: d.data.doctors } };
  }, []);
  const [busyId, setBusyId] = useState(null);

  const change = async (student, doctorId) => {
    setBusyId(student.studentId);
    try {
      if (doctorId) await adminApi.assign(student.studentId, doctorId);
      else await adminApi.unassign(student.studentId);
      toast.success(doctorId ? `${student.name} assigned.` : `${student.name} unassigned.`);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const assignments = data?.assignments || [];
  const doctors = (data?.doctors || []).filter((d) => d.user?.isActive);
  return (
    <>
      <PageHeader title="Doctor-student assignment" subtitle="A doctor can open the health records of assigned students only. Changes apply immediately." />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {assignments.length === 0 ? <div className="card"><EmptyState icon={UserCheck} title="No students to assign" message="Students appear here after they register." /></div> : (
          <Table headers={['Student ID', 'Student', 'Department', 'Assigned doctor']}>
            {assignments.map((s) => (
              <tr key={s._id}>
                <td className="td"><Badge tone="teal">{s.studentId}</Badge></td>
                <td className="td font-medium text-slate-900">{s.name}</td>
                <td className="td">{s.department || '-'}</td>
                <td className="td">
                  <select className="input max-w-xs" aria-label={`Doctor for ${s.name}`} disabled={busyId === s.studentId} value={s.assignedDoctor?.doctorId || ''} onChange={(e) => change(s, e.target.value)}>
                    <option value="">Unassigned</option>
                    {doctors.map((d) => <option key={d.doctorId} value={d.doctorId}>{d.name} ({d.doctorId})</option>)}
                    {s.assignedDoctor && !doctors.some((d) => d.doctorId === s.assignedDoctor.doctorId) && <option value={s.assignedDoctor.doctorId}>{s.assignedDoctor.name} (disabled)</option>}
                  </select>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </AsyncView>
    </>
  );
}
