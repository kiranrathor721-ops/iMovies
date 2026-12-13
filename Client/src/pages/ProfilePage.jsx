import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Container, Form, Button, Alert } from 'react-bootstrap';
import { FaUserCircle } from 'react-icons/fa';
import axiosClient from '../api/axiosClient.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (!user) {
    return (
      <Container className="py-5 text-center">
        <div className="imovies-card p-5 mx-auto" style={{ maxWidth: 460 }}>
          <FaUserCircle size={36} className="text-teal mb-3" />
          <h1 className="h4 fw-bold mb-2">Sign in to manage your profile</h1>
          <Button as={Link} to="/login" className="btn-teal px-4 rounded-3 mt-2">
            Sign in
          </Button>
        </div>
      </Container>
    );
  }

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatus('');
    setError('');
    try {
      const { data } = await axiosClient.put('/api/auth/profile', { name, phone });
      updateUser(data.user);
      setStatus('Profile updated successfully.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container className="py-5">
      <div className="imovies-card p-4 p-md-5 mx-auto" style={{ maxWidth: 560 }}>
        <h1 className="font-display h2 fw-bold mb-1">Account Profile</h1>
        <p className="text-muted small mb-4">Manage your contact details for ticket confirmations.</p>

        {status && <Alert variant="success">{status}</Alert>}
        {error && <Alert variant="danger">{error}</Alert>}

        <Form onSubmit={handleSave}>
          <Form.Group className="mb-3">
            <Form.Label className="small fw-semibold">Full Name</Form.Label>
            <Form.Control value={name} onChange={(e) => setName(e.target.value)} required />
          </Form.Group>
          <Form.Group className="mb-3">
            <Form.Label className="small fw-semibold">Email</Form.Label>
            <Form.Control value={user.email} disabled />
          </Form.Group>
          <Form.Group className="mb-4">
            <Form.Label className="small fw-semibold">Mobile Phone</Form.Label>
            <Form.Control value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Form.Group>
          <Button type="submit" disabled={saving} className="btn-teal px-4 rounded-3">
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </Form>
      </div>
    </Container>
  );
}
