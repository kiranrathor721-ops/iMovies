import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Container, Row, Col, Button, Modal, Form, Alert, Spinner, Badge } from 'react-bootstrap';
import { FaTicketAlt, FaCalendarAlt, FaTimesCircle, FaExchangeAlt } from 'react-icons/fa';
import axiosClient from '../api/axiosClient.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function BookingsPage() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [altShows, setAltShows] = useState([]);
  const [selectedNewShowId, setSelectedNewShowId] = useState('');

  const loadData = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [bRes, pRes] = await Promise.all([
        axiosClient.get('/api/bookings/mine'),
        axiosClient.get('/api/payments/history'),
      ]);
      setBookings(bRes.data.bookings || []);
      setTransactions(pRes.data.transactions || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCancel = async (bookingId) => {
    try {
      await axiosClient.patch(`/api/bookings/${bookingId}/cancel`);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const openReschedule = async (booking) => {
    setRescheduleTarget(booking);
    try {
      const { data } = await axiosClient.get('/api/shows', { params: { movieId: booking.movie_id } });
      const others = (data.shows || []).filter((s) => s.id !== booking.show_id);
      setAltShows(others);
      setSelectedNewShowId(others[0]?.id || '');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleTarget || !selectedNewShowId) return;
    try {
      await axiosClient.patch(`/api/bookings/${rescheduleTarget.id}/reschedule`, {
        newShowId: selectedNewShowId,
      });
      setRescheduleTarget(null);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  if (!user) {
    return (
      <Container className="py-5 text-center">
        <div className="imovies-card p-5 mx-auto" style={{ maxWidth: 480 }}>
          <FaTicketAlt size={32} className="text-teal mb-3" />
          <h1 className="h4 fw-bold mb-2">Sign in to view your tickets</h1>
          <p className="text-muted small mb-4">
            Access e-tickets, reschedule upcoming showtimes, and review payment receipts.
          </p>
          <Button as={Link} to="/login" className="btn-teal px-4 rounded-3">
            Sign in
          </Button>
        </div>
      </Container>
    );
  }

  return (
    <Container className="py-4">
      <h1 className="font-display display-6 fw-bold mb-4">My Tickets &amp; Payments</h1>
      {error && <Alert variant="danger">{error}</Alert>}

      {loading ? (
        <div className="text-center py-5">
          <Spinner animation="border" variant="success" />
        </div>
      ) : bookings.length === 0 ? (
        <div className="imovies-card p-5 text-center">
          <p className="text-muted mb-3">You have not booked any tickets yet.</p>
          <Button as={Link} to="/" className="btn-teal rounded-3">
            Browse Movies
          </Button>
        </div>
      ) : (
        <Row className="g-4">
          <Col lg={8}>
            <div className="d-grid gap-3">
              {bookings.map((b) => {
                const seats = Array.isArray(b.seats) ? b.seats : JSON.parse(b.seats_json || '[]');
                const isCancelled = b.booking_status === 'cancelled';
                return (
                  <div key={b.id} className="imovies-card p-4">
                    <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                      <div>
                        <div className="small font-monospace text-muted">{b.booking_code}</div>
                        <h2 className="h5 fw-bold mb-0">{b.movie_title}</h2>
                      </div>
                      <Badge bg={isCancelled ? 'secondary' : 'success'} className="px-3 py-2">
                        {b.booking_status.toUpperCase()}
                      </Badge>
                    </div>
                    <div className="small text-muted mb-3">
                      <FaCalendarAlt className="me-1 text-teal" />
                      {b.show_date} at {b.show_time} · {b.theatre_name} ({b.screen_name})
                    </div>
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 border-top pt-3">
                      <div className="small">
                        Seats: <strong className="text-dark">{seats.join(', ')}</strong> · Paid{' '}
                        <strong className="text-teal">₹{b.total_amount}</strong> ({b.payment_method})
                      </div>
                      {!isCancelled && (
                        <div className="d-flex gap-2">
                          <Button
                            size="sm"
                            variant="outline-secondary"
                            onClick={() => openReschedule(b)}
                            className="d-inline-flex align-items-center gap-1 rounded-3"
                          >
                            <FaExchangeAlt size={12} /> Reschedule
                          </Button>
                          <Button
                            size="sm"
                            variant="outline-danger"
                            onClick={() => handleCancel(b.id)}
                            className="d-inline-flex align-items-center gap-1 rounded-3"
                          >
                            <FaTimesCircle size={12} /> Cancel
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Col>

          <Col lg={4}>
            <div className="imovies-card p-4">
              <h2 className="h6 fw-bold mb-3">Payment Receipts</h2>
              {transactions.length === 0 ? (
                <div className="small text-muted">No payment records yet.</div>
              ) : (
                <div className="d-grid gap-3">
                  {transactions.map((t) => (
                    <div key={t.id} className="border-bottom pb-2 small">
                      <div className="d-flex justify-content-between fw-semibold">
                        <span>{t.movie_title}</span>
                        <span className="text-teal">₹{t.amount}</span>
                      </div>
                      <div className="text-muted">
                        {t.method} · {t.status}
                      </div>
                      <div className="font-monospace text-muted" style={{ fontSize: 11 }}>
                        Ref: {t.transaction_ref}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Col>
        </Row>
      )}

      <Modal show={Boolean(rescheduleTarget)} onHide={() => setRescheduleTarget(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="fs-5 fw-bold">Reschedule Showtime</Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleReschedule}>
          <Modal.Body>
            {altShows.length === 0 ? (
              <div className="text-muted small">No alternative showtimes available for this movie.</div>
            ) : (
              <Form.Group>
                <Form.Label className="small fw-semibold">Choose New Showtime</Form.Label>
                <Form.Select
                  value={selectedNewShowId}
                  onChange={(e) => setSelectedNewShowId(e.target.value)}
                >
                  {altShows.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.show_date} · {s.show_time} — {s.theatre_name} ({s.available_seats} free)
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-secondary" onClick={() => setRescheduleTarget(null)}>
              Close
            </Button>
            <Button type="submit" disabled={altShows.length === 0} className="btn-teal">
              Confirm Reschedule
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </Container>
  );
}
