import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Container, Form, Button, Alert } from 'react-bootstrap';
import { FaFilm } from 'react-icons/fa';
import axiosClient from '../api/axiosClient.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function LoginPage({ initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { establishSession } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register' ? { name, email, phone, password } : { email, password };
      const { data } = await axiosClient.post(endpoint, payload);
      await establishSession(data.token, data.user);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Container className="py-5">
      <div className="imovies-card p-4 p-md-5 mx-auto" style={{ maxWidth: 460 }}>
        <div className="text-center mb-4">
          <span
            className="d-inline-flex align-items-center justify-content-center rounded-3 text-white mb-3"
            style={{ width: 44, height: 44, backgroundColor: '#0F766E' }}
          >
            <FaFilm size={20} />
          </span>
          <h1 className="font-display h2 fw-bold mb-1">
            {mode === 'register' ? 'Create your iMovies account' : 'Welcome back to iMovies'}
          </h1>
          <p className="text-muted small mb-0">
            {mode === 'register'
              ? 'Reserve tickets across Ujjain cinemas with instant UPI & card checkout.'
              : 'Sign in to access your booked tickets and saved films.'}
          </p>
        </div>

        <div className="btn-group w-100 mb-4">
          <Button
            type="button"
            variant={mode === 'login' ? 'success' : 'outline-secondary'}
            className={mode === 'login' ? 'btn-teal' : ''}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Sign in
          </Button>
          <Button
            type="button"
            variant={mode === 'register' ? 'success' : 'outline-secondary'}
            className={mode === 'register' ? 'btn-teal' : ''}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Create account
          </Button>
        </div>

        {error && <Alert variant="danger">{error}</Alert>}

        <Form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <>
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold">Full Name</Form.Label>
                <Form.Control
                  type="text"
                  placeholder="Aarav Sharma"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </Form.Group>
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold">Mobile Number (optional)</Form.Label>
                <Form.Control
                  type="tel"
                  placeholder="+91 98260 00000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Form.Group>
            </>
          )}

          <Form.Group className="mb-3">
            <Form.Label className="small fw-semibold">Email Address</Form.Label>
            <Form.Control
              type="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Form.Group>

          <Form.Group className="mb-4">
            <Form.Label className="small fw-semibold">Password</Form.Label>
            <Form.Control
              type="password"
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </Form.Group>

          <Button type="submit" disabled={submitting} className="btn-teal w-100 py-2 rounded-3 mb-3">
            {submitting ? 'Please wait...' : mode === 'register' ? 'Create Account' : 'Sign In'}
          </Button>
        </Form>

        <div className="text-center small text-muted">
          Theater staff?{' '}
          <Link to="/admin" className="text-teal fw-semibold text-decoration-none">
            Open Admin Console
          </Link>
        </div>
      </div>
    </Container>
  );
}
