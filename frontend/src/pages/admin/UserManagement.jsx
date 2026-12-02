import { useState } from 'react';
import { Users } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { adminApi } from '../../services/endpoints';
import { getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { AsyncView, Badge, EmptyState, PageHeader, Table, fmtDateTime } from '../../components/ui';

export default function UserManagement() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [role, setRole] = useState('');
  const { data, loading, error, reload } = useFetch(() => adminApi.users(role), [role]);
  const [busyId, setBusyId] = useState(null);

  const toggle = async (u) => {
    setBusyId(u._id);
    try {
      await adminApi.setUserStatus(u._id, !u.isActive);
      toast.success(`${u.name} ${u.isActive ? 'disabled' : 'enabled'}.`);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const users = data?.users || [];
  return (
    <>
      <PageHeader title="User management" subtitle="Disabled users cannot log in or use an existing session."
        actions={<select className="input w-40" aria-label="Filter by role" value={role} onChange={(e) => setRole(e.target.value)}><option value="">All roles</option><option value="student">Students</option><option value="doctor">Doctors</option><option value="admin">Admins</option></select>} />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {users.length === 0 ? <div className="card"><EmptyState icon={Users} title="No users found" /></div> : (
          <Table headers={['Name', 'Email', 'Role', 'Status', 'Last login', 'Actions']}>
            {users.map((u) => (
              <tr key={u._id}>
                <td className="td font-medium text-slate-900">{u.name}</td>
                <td className="td">{u.email}</td>
                <td className="td"><Badge tone={u.role === 'admin' ? 'red' : u.role === 'doctor' ? 'blue' : 'teal'}>{u.role}</Badge></td>
                <td className="td"><Badge tone={u.isActive ? 'green' : 'slate'}>{u.isActive ? 'active' : 'disabled'}</Badge></td>
                <td className="td whitespace-nowrap">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : 'Never'}</td>
                <td className="td">{u._id !== me.id && <button className={u.isActive ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'} disabled={busyId === u._id} onClick={() => toggle(u)}>{u.isActive ? 'Disable' : 'Enable'}</button>}</td>
              </tr>
            ))}
          </Table>
        )}
      </AsyncView>
    </>
  );
}
