import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { homePathFor, useAuth } from '../context/AuthContext';

// Shown when the user is signed in but NOT allowed (wrong role, or the backend answered 403).
// `inline` renders inside a page; otherwise it fills the screen.
export default function AccessDenied({ message, inline = false, extra }) {
  const { user } = useAuth();
  const body = (
    <div className={`mx-auto flex max-w-md flex-col items-center text-center ${inline ? 'card px-6 py-12' : ''}`} role="alert">
      <div className="mb-4 rounded-full bg-rose-50 p-4 text-rose-600"><ShieldAlert className="h-8 w-8" /></div>
      <div className="text-sm font-bold uppercase tracking-wide text-rose-600">403 · Access denied</div>
      <h1 className="mt-2 text-2xl font-bold">You are not allowed to open this</h1>
      <p className="mt-2 text-sm text-slate-500">
        {message || 'Your account does not have permission to view this page or record.'} Access is granted by role and by ownership, and this
        attempt has been recorded.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {user ? <Link to={homePathFor(user.role)} className="btn-primary">Go to my dashboard</Link> : <Link to="/login" className="btn-primary">Log in</Link>}
        {extra}
      </div>
    </div>
  );
  return inline ? body : <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">{body}</div>;
}
