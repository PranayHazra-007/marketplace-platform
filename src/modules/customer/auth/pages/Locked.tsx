import { Link } from 'react-router-dom';
export default function Locked() {
  return (
    <>
      <h1>Account unavailable</h1>
      <p>
        Access is restricted. If this was unexpected, ask marketplace support to review your
        account.
      </p>
      <Link to="/help">Help center (coming soon)</Link>
      <Link to="/login">Back to sign in</Link>
    </>
  );
}
