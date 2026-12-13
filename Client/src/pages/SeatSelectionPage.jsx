import { useEffect, useState, useRef, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Container, Row, Col, Button, Modal, Form, Alert, Spinner } from 'react-bootstrap';
import {
  FaArrowLeft,
  FaCheckCircle,
  FaLock,
  FaCreditCard,
  FaMobileAlt,
  FaUniversity,
  FaTicketAlt,
} from 'react-icons/fa';
import axiosClient from '../api/axiosClient.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function SeatSelectionPage() {
  const { showId } = useParams();
  const navigate = useNavigate();
  const { user, sessionId } = useAuth();

  const [show, setShow] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [bookedSeats, setBookedSeats] = useState([]);
  const [lockedSeats, setLockedSeats] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);

  const [gatewayConfig, setGatewayConfig] = useState({
    mode: 'sandbox',
    convenienceFeePerSeat: 25,
    methods: ['UPI (GPay / PhonePe)', 'Credit / Debit Card', 'Net Banking'],
  });
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [activeOrder, setActiveOrder] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('UPI (GPay / PhonePe)');
  const [upiId, setUpiId] = useState('viewer@okicici');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [bankName, setBankName] = useState('State Bank of India');
  const [processingPayment, setProcessingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  const wsRef = useRef(null);

  const fetchShowDetails = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [showRes, payCfgRes] = await Promise.all([
        axiosClient.get(`/api/shows/${showId}`),
        axiosClient.get('/api/payments/config'),
      ]);
      const s = showRes.data.show;
      setShow(s);
      setBookedSeats(s.booked_seats || []);
      setLockedSeats(s.locked_seats || []);
      if (payCfgRes.data) setGatewayConfig(payCfgRes.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [showId]);

  useEffect(() => {
    fetchShowDetails();
  }, [fetchShowDetails]);

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'join_show', showId, sessionId }));
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (String(msg.showId) !== String(showId)) return;

        if (msg.type === 'seat_state') {
          setBookedSeats(msg.bookedSeats || []);
          setLockedSeats(msg.lockedSeats || []);
        } else if (msg.type === 'seat_locked') {
          setLockedSeats((prev) => [
            ...prev.filter((l) => l.seatId !== msg.seatId),
            { seatId: msg.seatId, sessionId: msg.sessionId, expiresAt: msg.expiresAt },
          ]);
        } else if (msg.type === 'seat_unlocked') {
          setLockedSeats((prev) => prev.filter((l) => l.seatId !== msg.seatId));
        } else if (msg.type === 'seats_booked') {
          setBookedSeats((prev) => Array.from(new Set([...prev, ...(msg.seats || [])])));
          setLockedSeats((prev) => prev.filter((l) => !(msg.seats || []).includes(l.seatId)));
          setSelectedSeats((prev) => prev.filter((s) => !(msg.seats || []).includes(s)));
        } else if (msg.type === 'lock_rejected') {
          setError(msg.reason || 'Seat is currently unavailable.');
        }
      } catch {
        // Ignore invalid WS messages
      }
    };

    return () => {
      ws.close();
    };
  }, [showId, sessionId]);

  const toggleSeat = (seatId) => {
    setError('');
    if (bookedSeats.includes(seatId)) return;
    const otherLock = lockedSeats.find((l) => l.seatId === seatId && l.sessionId !== sessionId);
    if (otherLock) return;

    const alreadySelected = selectedSeats.includes(seatId);
    if (alreadySelected) {
      setSelectedSeats((prev) => prev.filter((s) => s !== seatId));
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'unlock_seat', showId, seatId, sessionId }));
      }
    } else {
      if (selectedSeats.length >= 10) {
        setError('You can reserve up to 10 seats per booking.');
        return;
      }
      setSelectedSeats((prev) => [...prev, seatId]);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'lock_seat', showId, seatId, sessionId }));
      }
    }
  };

  if (loading) {
    return (
      <Container className="py-5 text-center">
        <Spinner animation="border" variant="success" />
      </Container>
    );
  }

  if (!show) {
    return (
      <Container className="py-5">
        <Alert variant="danger">{error || 'Showtime not found.'}</Alert>
        <Button as={Link} to="/" variant="outline-secondary">
          Back to Movies
        </Button>
      </Container>
    );
  }

  const rowsCount = Number(show.rows_count) || 8;
  const colsCount = Number(show.cols_count) || 10;
  const subtotal = selectedSeats.reduce((sum, s) => {
    const isVip = s.startsWith('G') || s.startsWith('H');
    return sum + (isVip ? show.vip_price : show.price);
  }, 0);
  const convenienceFee = selectedSeats.length * (gatewayConfig.convenienceFeePerSeat || 25);
  const grandTotal = subtotal + convenienceFee;

  const handleOpenGateway = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (selectedSeats.length === 0) return;

    setPaymentError('');
    setProcessingPayment(true);
    try {
      const { data } = await axiosClient.post('/api/payments/create-order', {
        showId,
        seats: selectedSeats,
        sessionId,
      });
      setActiveOrder(data.order);
      setCheckoutOpen(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleCompletePayment = async (e) => {
    e.preventDefault();
    if (!activeOrder) return;
    setPaymentError('');
    setProcessingPayment(true);

    try {
      const { data: authData } = await axiosClient.post('/api/payments/authorize-sandbox', {
        orderId: activeOrder.orderId,
        method: paymentMethod,
        details: {
          upiId,
          cardNumber,
          expiry: cardExpiry,
          cvv: cardCvv,
          bank: bankName,
        },
      });

      const { data: verifyData } = await axiosClient.post('/api/payments/verify', {
        orderId: authData.orderId,
        paymentId: authData.paymentId,
        signature: authData.signature,
        method: paymentMethod,
      });

      setConfirmedBooking(verifyData.booking);
      setCheckoutOpen(false);
      setSelectedSeats([]);
    } catch (err) {
      setPaymentError(err.message);
    } finally {
      setProcessingPayment(false);
    }
  };

  return (
    <Container className="py-4">
      <div className="mb-3">
        <Link
          to={`/movies/${show.movie_id}`}
          className="text-decoration-none text-muted small d-inline-flex align-items-center gap-1"
        >
          <FaArrowLeft size={12} /> Back to Showtimes
        </Link>
      </div>

      {confirmedBooking && (
        <Alert variant="success" className="imovies-card border-success p-4 mb-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div>
              <h2 className="h5 fw-bold text-success d-flex align-items-center gap-2 mb-1">
                <FaCheckCircle /> Booking Confirmed · {confirmedBooking.booking_code}
              </h2>
              <p className="mb-0 small text-dark">
                Seats: <strong>{(confirmedBooking.seats || []).join(', ')}</strong> · Paid ₹
                {confirmedBooking.total_amount} via {confirmedBooking.payment_method}
              </p>
            </div>
            <Button as={Link} to="/bookings" className="btn-teal rounded-3">
              <FaTicketAlt className="me-2" /> View Ticket
            </Button>
          </div>
        </Alert>
      )}

      <Row className="g-4">
        <Col lg={8}>
          <div className="imovies-card p-4">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
              <div>
                <h1 className="h4 fw-bold mb-1">{show.movie_title}</h1>
                <div className="small text-muted">
                  {show.theatre_name} ({show.theatre_location}) · {show.screen_name} · {show.show_date} at{' '}
                  {show.show_time}
                </div>
              </div>
            </div>

            {error && <Alert variant="warning">{error}</Alert>}

            <div className="text-center mb-4">
              <div className="cinema-screen-arc" />
              <div className="small text-muted text-uppercase" style={{ letterSpacing: '0.12em', fontSize: 11 }}>
                Screen This Way
              </div>
            </div>

            <div className="overflow-auto pb-2">
              <div className="d-flex flex-column align-items-center gap-2" style={{ minWidth: 440 }}>
                {Array.from({ length: rowsCount }).map((_, rIdx) => {
                  const rowLetter = String.fromCharCode(65 + rIdx);
                  const isVipRow = rowLetter === 'G' || rowLetter === 'H';
                  return (
                    <div key={rowLetter} className="d-flex align-items-center gap-2">
                      <span className="small fw-bold text-muted" style={{ width: 20 }}>
                        {rowLetter}
                      </span>
                      <div className="d-flex gap-1">
                        {Array.from({ length: colsCount }).map((__, cIdx) => {
                          const seatId = `${rowLetter}${cIdx + 1}`;
                          const isBooked = bookedSeats.includes(seatId);
                          const isSelected = selectedSeats.includes(seatId);
                          const lockedOther = lockedSeats.some(
                            (l) => l.seatId === seatId && l.sessionId !== sessionId
                          );

                          let cls = 'seat-btn';
                          if (isVipRow) cls += ' seat-vip';
                          if (isBooked) cls += ' seat-booked';
                          else if (lockedOther) cls += ' seat-locked-other';
                          else if (isSelected) cls += ' seat-selected';

                          return (
                            <button
                              key={seatId}
                              type="button"
                              disabled={isBooked || lockedOther}
                              onClick={() => toggleSeat(seatId)}
                              className={cls}
                              title={`${seatId} (${isVipRow ? `VIP ₹${show.vip_price}` : `Standard ₹${show.price}`})`}
                            >
                              {cIdx + 1}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="d-flex flex-wrap justify-content-center gap-4 mt-4 pt-3 border-top small text-muted">
              <span className="d-inline-flex align-items-center gap-2">
                <span className="seat-btn" style={{ width: 20, height: 20 }} /> Standard (₹{show.price})
              </span>
              <span className="d-inline-flex align-items-center gap-2">
                <span className="seat-btn seat-vip" style={{ width: 20, height: 20 }} /> VIP Rows G–H (₹
                {show.vip_price})
              </span>
              <span className="d-inline-flex align-items-center gap-2">
                <span className="seat-btn seat-selected" style={{ width: 20, height: 20 }} /> Selected
              </span>
              <span className="d-inline-flex align-items-center gap-2">
                <span className="seat-btn seat-locked-other" style={{ width: 20, height: 20 }} /> Held
              </span>
              <span className="d-inline-flex align-items-center gap-2">
                <span className="seat-btn seat-booked" style={{ width: 20, height: 20 }} /> Booked
              </span>
            </div>
          </div>
        </Col>

        <Col lg={4}>
          <div className="imovies-card p-4 sticky-top" style={{ top: 80 }}>
            <h2 className="h5 fw-bold mb-3">Booking Summary</h2>
            <div className="small text-muted mb-3">
              Selected Seats:{' '}
              <strong className="text-dark">
                {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None selected'}
              </strong>
            </div>
            <div className="d-flex justify-content-between small mb-2">
              <span className="text-muted">Ticket Subtotal</span>
              <span className="fw-semibold">₹{subtotal}</span>
            </div>
            <div className="d-flex justify-content-between small mb-3">
              <span className="text-muted">Convenience Fee (₹25/seat)</span>
              <span className="fw-semibold">₹{convenienceFee}</span>
            </div>
            <div className="d-flex justify-content-between border-top pt-3 mb-4">
              <span className="fw-bold">Payable Total</span>
              <span className="h5 fw-bold text-teal mb-0">₹{grandTotal}</span>
            </div>

            <Button
              disabled={selectedSeats.length === 0 || processingPayment}
              onClick={handleOpenGateway}
              className="btn-teal w-100 py-2 rounded-3"
            >
              <FaLock className="me-2" />
              {processingPayment
                ? 'Creating Order...'
                : user
                ? `Proceed to Pay ₹${grandTotal}`
                : 'Sign in to Book'}
            </Button>
          </div>
        </Col>
      </Row>

      <Modal show={checkoutOpen} onHide={() => setCheckoutOpen(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="fs-5 fw-bold">iMovies Secure Payment Gateway</Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleCompletePayment}>
          <Modal.Body>
            {activeOrder && (
              <div className="bg-light rounded-3 p-3 mb-3 small">
                <div className="d-flex justify-content-between">
                  <span className="text-muted">Order ID</span>
                  <span className="font-monospace">{activeOrder.orderId}</span>
                </div>
                <div className="d-flex justify-content-between mt-1">
                  <span className="text-muted">Seats ({activeOrder.seats.join(', ')})</span>
                  <strong className="text-teal">₹{activeOrder.amount} INR</strong>
                </div>
              </div>
            )}

            <Form.Label className="small fw-semibold">Choose Payment Method</Form.Label>
            <div className="d-grid gap-2 mb-3">
              {gatewayConfig.methods.map((m) => (
                <Button
                  key={m}
                  type="button"
                  variant={paymentMethod === m ? 'success' : 'outline-secondary'}
                  className={`text-start d-flex align-items-center gap-2 ${
                    paymentMethod === m ? 'btn-teal' : ''
                  }`}
                  onClick={() => setPaymentMethod(m)}
                >
                  {m.includes('UPI') ? (
                    <FaMobileAlt />
                  ) : m.includes('Card') ? (
                    <FaCreditCard />
                  ) : (
                    <FaUniversity />
                  )}
                  <span>{m}</span>
                </Button>
              ))}
            </div>

            {paymentMethod === 'UPI (GPay / PhonePe)' && (
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold">UPI ID</Form.Label>
                <Form.Control
                  type="text"
                  placeholder="name@okicici"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  required
                />
              </Form.Group>
            )}

            {paymentMethod === 'Credit / Debit Card' && (
              <>
                <Form.Group className="mb-2">
                  <Form.Label className="small fw-semibold">Card Number (16 digits)</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="4111 2222 3333 4444"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    required
                  />
                </Form.Group>
                <Row className="g-2 mb-3">
                  <Col>
                    <Form.Label className="small fw-semibold">Expiry (MM/YY)</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="08/29"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      required
                    />
                  </Col>
                  <Col>
                    <Form.Label className="small fw-semibold">CVV</Form.Label>
                    <Form.Control
                      type="password"
                      placeholder="123"
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      required
                    />
                  </Col>
                </Row>
              </>
            )}

            {paymentMethod === 'Net Banking' && (
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold">Select Bank</Form.Label>
                <Form.Select value={bankName} onChange={(e) => setBankName(e.target.value)}>
                  <option>State Bank of India</option>
                  <option>HDFC Bank</option>
                  <option>ICICI Bank</option>
                  <option>Axis Bank</option>
                  <option>Punjab National Bank</option>
                </Form.Select>
              </Form.Group>
            )}

            {paymentError && <Alert variant="danger">{paymentError}</Alert>}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-secondary" onClick={() => setCheckoutOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={processingPayment} className="btn-teal">
              {processingPayment ? 'Verifying Payment...' : `Pay ₹${activeOrder?.amount || grandTotal}`}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </Container>
  );
}
