import { useState } from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, Search } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { adminApi } from '../../services/endpoints';
import { AsyncView, Badge, EmptyState, PageHeader, Table, fmtDate } from '../../components/ui';

export default function StudentManagement() {
  const { data, loading, error, reload } = useFetch(() => adminApi.students(), []);
  const [q, setQ] = useState('');
  const all = data?.students || [];
  const students = all.filter((s) => `${s.name} ${s.studentId} ${s.email} ${s.department || ''}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <PageHeader title="Student management" subtitle="Profile overview. Medical details are visible only to the student and their assigned doctor." />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {all.length === 0 ? <div className="card"><EmptyState icon={GraduationCap} title="No students yet" message="Students appear here after they register." /></div> : (
          <>
            <div className="relative mb-4 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input className="input pl-9" placeholder="Search students" aria-label="Search students" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {students.length === 0 ? <div className="card"><EmptyState title="No matches" /></div> : (
              <Table headers={['Student ID', 'Name', 'Department', 'Registered', 'Assigned doctor', 'Account']}>
                {students.map((s) => (
                  <tr key={s._id}>
                    <td className="td"><Badge tone="teal">{s.studentId}</Badge></td>
                    <td className="td font-medium text-slate-900">{s.name}<div className="text-xs font-normal text-slate-500">{s.email}</div></td>
                    <td className="td">{s.department || '-'}</td>
                    <td className="td whitespace-nowrap">{fmtDate(s.createdAt)}</td>
                    <td className="td">{s.assignedDoctor ? s.assignedDoctor.name : <Link to="/admin/assignments" className="font-semibold text-amber-700 hover:underline">Unassigned</Link>}</td>
                    <td className="td"><Badge tone={s.user?.isActive === false ? 'slate' : 'green'}>{s.user?.isActive === false ? 'disabled' : 'active'}</Badge></td>
                  </tr>
                ))}
              </Table>
            )}
          </>
        )}
      </AsyncView>
    </>
  );
}
