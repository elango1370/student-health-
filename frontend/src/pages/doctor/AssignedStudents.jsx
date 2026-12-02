import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Users } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { doctorApi } from '../../services/endpoints';
import { AsyncView, Badge, EmptyState, PageHeader, Table } from '../../components/ui';

export default function AssignedStudents() {
  const { data, loading, error, reload } = useFetch(() => doctorApi.students(), []);
  const [q, setQ] = useState('');
  const all = data?.students || [];
  const students = all.filter((s) => `${s.name} ${s.studentId} ${s.department || ''}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <PageHeader title="Assigned students" subtitle="Only students assigned to you appear here." />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {all.length === 0 ? (
          <div className="card"><EmptyState icon={Users} title="No students assigned yet" message="Once an administrator assigns students to you, they will be listed here." /></div>
        ) : (
          <>
            <div className="relative mb-4 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input className="input pl-9" placeholder="Search by name, ID or department" aria-label="Search students" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {students.length === 0 ? <div className="card"><EmptyState title="No matches" message="Try a different search." /></div> : (
              <Table headers={['Student ID', 'Name', 'Department', 'Blood group', 'Allergies', 'Actions']}>
                {students.map((s) => (
                  <tr key={s.studentId}>
                    <td className="td"><Badge tone="teal">{s.studentId}</Badge></td>
                    <td className="td font-medium text-slate-900">{s.name}<div className="text-xs font-normal text-slate-500">{s.email}</div></td>
                    <td className="td">{s.department || '-'}</td>
                    <td className="td">{s.bloodGroup}</td>
                    <td className="td">{s.allergies?.length ? s.allergies.join(', ') : 'None'}</td>
                    <td className="td whitespace-nowrap">
                      <div className="flex gap-2">
                        <Link to={`/doctor/students/${s.studentId}`} className="btn-secondary btn-sm">View record</Link>
                        <Link to={`/doctor/students/${s.studentId}/add-record`} className="btn-primary btn-sm">Add entry</Link>
                      </div>
                    </td>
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
