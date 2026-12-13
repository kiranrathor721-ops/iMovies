import { useEffect, useState, useCallback } from 'react';
import { Container, Row, Col, Tabs, Tab, Form, Button, Table, Alert, Spinner, Badge } from 'react-bootstrap';
import { FaShieldAlt, FaTrashAlt, FaCheck, FaEyeSlash } from 'react-icons/fa';
import axiosClient from '../api/axiosClient.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function AdminDashboardPage() {
  const { user, establishSession } = useAuth();

  const [adminStatus, setAdminStatus] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const [setupName, setSetupName] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginPasscode, setLoginPasscode] = useState('');
  const [authError, setAuthError] = useState('');

  const [overview, setOverview] = useState(null);
  const [movies, setMovies] = useState([]);
  const [theatres, setTheatres] = useState([]);
  const [shows, setShows] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [users, setUsers] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [opError, setOpError] = useState('');
  const [opSuccess, setOpSuccess] = useState('');

  const [movieForm, setMovieForm] = useState({
    title: '',
    genre: 'Drama',
    language: 'Hindi',
    duration_mins: 130,
    director: '',
    cast_list: '',
    synopsis: '',
    poster_url: '',
    format_tags: '4K Laser · Dolby Atmos',
  });
  const [theatreForm, setTheatreForm] = useState({
    name: '',
    location: '',
    city: 'Ujjain',
    screens_count: 4,
    amenities: 'Dolby Atmos, 4K Laser',
  });
  const [showForm, setShowForm] = useState({
    movie_id: '',
    theatre_id: '',
    screen_name: 'Audi 1',
    show_date: new Date().toISOString().split('T')[0],
    show_time: '18:30',
    price: 190,
    vip_price: 320,
  });

  useEffect(() => {
    axiosClient
      .get('/api/admin/status')
      .then(({ data }) => setAdminStatus(data))
      .catch(() => setAdminStatus({ needsBootstrap: false, hasAdminAccount: true, envPasscodeConfigured: false }))
      .finally(() => setLoadingStatus(false));
  }, []);

  const loadConsoleData = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    setOpError('');
    try {
      const [ov, mv, th, sh, bk, us, rv] = await Promise.all([
        axiosClient.get('/api/admin/overview'),
        axiosClient.get('/api/movies'),
        axiosClient.get('/api/theatres'),
        axiosClient.get('/api/shows'),
        axiosClient.get('/api/admin/bookings'),
        axiosClient.get('/api/admin/users'),
        axiosClient.get('/api/admin/reviews'),
      ]);
      setOverview(ov.data);
      const mvList = mv.data.movies || [];
      const thList = th.data.theatres || [];
      setMovies(mvList);
      setTheatres(thList);
      setShows(sh.data.shows || []);
      setBookings(bk.data.bookings || []);
      setUsers(us.data.users || []);
      setReviews(rv.data.reviews || []);
      setShowForm((prev) => ({
        ...prev,
        movie_id: prev.movie_id || mvList[0]?.id || '',
        theatre_id: prev.theatre_id || thList[0]?.id || '',
      }));
    } catch (err) {
      setOpError(err.message);
    }
  }, [user]);

  useEffect(() => {
    loadConsoleData();
  }, [loadConsoleData]);

  const handleBootstrap = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      const { data } = await axiosClient.post('/api/admin/bootstrap', {
        name: setupName,
        email: setupEmail,
        password: setupPassword,
      });
      await establishSession(data.token, data.user);
      setAdminStatus({ needsBootstrap: false, hasAdminAccount: true, envPasscodeConfigured: false });
    } catch (err) {
      setAuthError(err.message);
    }
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      const payload = adminStatus?.envPasscodeConfigured
        ? { passcode: loginPasscode }
        : { email: loginEmail, password: loginPassword };
      const { data } = await axiosClient.post('/api/admin/login', payload);
      await establishSession(data.token, data.user);
    } catch (err) {
      setAuthError(err.message);
    }
  };

  if (loadingStatus) {
    return (
      <Container className="py-5 text-center">
        <Spinner animation="border" variant="success" />
      </Container>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <Container className="py-5">
        <div className="imovies-card p-4 p-md-5 mx-auto" style={{ maxWidth: 480 }}>
          <div className="d-flex align-items-center gap-2 mb-3">
            <FaShieldAlt size={24} className="text-teal" />
            <h1 className="h4 fw-bold mb-0">
              {adminStatus?.needsBootstrap ? 'Claim First-Run Admin Account' : 'Admin Console Sign In'}
            </h1>
          </div>
          {authError && <Alert variant="danger">{authError}</Alert>}

          {adminStatus?.needsBootstrap ? (
            <Form onSubmit={handleBootstrap}>
              <p className="small text-muted">
                No administrator exists yet. Create the primary theater operations account below.
              </p>
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold">Administrator Name</Form.Label>
                <Form.Control value={setupName} onChange={(e) => setSetupName(e.target.value)} required />
              </Form.Group>
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold">Admin Email</Form.Label>
                <Form.Control
                  type="email"
                  value={setupEmail}
                  onChange={(e) => setSetupEmail(e.target.value)}
                  required
                />
              </Form.Group>
              <Form.Group className="mb-4">
                <Form.Label className="small fw-semibold">Password (min 8 chars)</Form.Label>
                <Form.Control
                  type="password"
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  required
                />
              </Form.Group>
              <Button type="submit" className="btn-teal w-100 rounded-3">
                Create Administrator Account
              </Button>
            </Form>
          ) : adminStatus?.envPasscodeConfigured ? (
            <Form onSubmit={handleAdminLogin}>
              <Form.Group className="mb-4">
                <Form.Label className="small fw-semibold">Admin Passcode</Form.Label>
                <Form.Control
                  type="password"
                  value={loginPasscode}
                  onChange={(e) => setLoginPasscode(e.target.value)}
                  required
                />
              </Form.Group>
              <Button type="submit" className="btn-teal w-100 rounded-3">
                Unlock Console
              </Button>
            </Form>
          ) : (
            <Form onSubmit={handleAdminLogin}>
              <Form.Group className="mb-3">
                <Form.Label className="small fw-semibold">Admin Email</Form.Label>
                <Form.Control
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  required
                />
              </Form.Group>
              <Form.Group className="mb-4">
                <Form.Label className="small fw-semibold">Password</Form.Label>
                <Form.Control
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  required
                />
              </Form.Group>
              <Button type="submit" className="btn-teal w-100 rounded-3">
                Sign In as Administrator
              </Button>
            </Form>
          )}
        </div>
      </Container>
    );
  }

  return (
    <Container className="py-4">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h1 className="font-display display-6 fw-bold mb-0">Operations &amp; Admin Console</h1>
          <div className="small text-muted">Manage Ujjain movies, multiplexes, showtimes, and bookings.</div>
        </div>
      </div>

      {opError && <Alert variant="danger">{opError}</Alert>}
      {opSuccess && <Alert variant="success">{opSuccess}</Alert>}

      {overview && (
        <Row xs={2} md={4} className="g-3 mb-4">
          <Col>
            <div className="imovies-card p-3">
              <div className="small text-muted">Gross Box Office</div>
              <div className="h4 fw-bold text-teal mb-0">₹{overview.totals.grossRevenue}</div>
            </div>
          </Col>
          <Col>
            <div className="imovies-card p-3">
              <div className="small text-muted">Active Bookings</div>
              <div className="h4 fw-bold mb-0">{overview.totals.activeBookings}</div>
            </div>
          </Col>
          <Col>
            <div className="imovies-card p-3">
              <div className="small text-muted">Movies / Showtimes</div>
              <div className="h4 fw-bold mb-0">
                {overview.totals.movieCount} / {overview.totals.showCount}
              </div>
            </div>
          </Col>
          <Col>
            <div className="imovies-card p-3">
              <div className="small text-muted">Registered Guests</div>
              <div className="h4 fw-bold mb-0">{overview.totals.customerCount}</div>
            </div>
          </Col>
        </Row>
      )}

      <div className="imovies-card p-4">
        <Tabs defaultActiveKey="movies" className="mb-3">
          <Tab eventKey="movies" title={`Movies (${movies.length})`}>
            <Form
              onSubmit={async (e) => {
                e.preventDefault();
                setOpError('');
                setOpSuccess('');
                try {
                  await axiosClient.post('/api/movies', movieForm);
                  setMovieForm({
                    ...movieForm,
                    title: '',
                    director: '',
                    cast_list: '',
                    synopsis: '',
                    poster_url: '',
                  });
                  await loadConsoleData();
                  setOpSuccess('Movie added successfully! Go to Showtimes tab to schedule a show.');
                } catch (err) {
                  setOpError(err.message || 'Unable to add movie.');
                }
              }}
              className="border-bottom pb-3 mb-3"
            >
              <Row className="g-2 mb-2">
                <Col md={4}>
                  <Form.Control
                    placeholder="Movie Title *"
                    value={movieForm.title}
                    onChange={(e) => setMovieForm({ ...movieForm, title: e.target.value })}
                    required
                  />
                </Col>
                <Col md={2}>
                  <Form.Control
                    placeholder="Genre"
                    value={movieForm.genre}
                    onChange={(e) => setMovieForm({ ...movieForm, genre: e.target.value })}
                  />
                </Col>
                <Col md={2}>
                  <Form.Control
                    placeholder="Language"
                    value={movieForm.language}
                    onChange={(e) => setMovieForm({ ...movieForm, language: e.target.value })}
                  />
                </Col>
                <Col md={2}>
                  <Form.Control
                    type="number"
                    placeholder="Mins"
                    value={movieForm.duration_mins}
                    onChange={(e) => setMovieForm({ ...movieForm, duration_mins: Number(e.target.value) })}
                  />
                </Col>
                <Col md={2}>
                  <Button type="submit" className="btn-teal w-100">
                    Add Movie
                  </Button>
                </Col>
              </Row>
              <Row className="g-2">
                <Col md={4}>
                  <Form.Control
                    size="sm"
                    placeholder="Director (optional)"
                    value={movieForm.director}
                    onChange={(e) => setMovieForm({ ...movieForm, director: e.target.value })}
                  />
                </Col>
                <Col md={4}>
                  <Form.Control
                    size="sm"
                    placeholder="Poster Image URL (optional)"
                    value={movieForm.poster_url}
                    onChange={(e) => setMovieForm({ ...movieForm, poster_url: e.target.value })}
                  />
                </Col>
                <Col md={4}>
                  <Form.Control
                    size="sm"
                    placeholder="Short Synopsis (optional)"
                    value={movieForm.synopsis}
                    onChange={(e) => setMovieForm({ ...movieForm, synopsis: e.target.value })}
                  />
                </Col>
              </Row>
            </Form>
            <Table responsive hover size="sm">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Genre</th>
                  <th>Language</th>
                  <th>Duration</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {movies.map((m) => (
                  <tr key={m.id}>
                    <td className="fw-semibold">{m.title}</td>
                    <td>{m.genre}</td>
                    <td>{m.language}</td>
                    <td>{m.duration_mins}m</td>
                    <td className="text-end">
                      <Button
                        size="sm"
                        variant="outline-danger"
                        onClick={async () => {
                          setOpError('');
                          setOpSuccess('');
                          try {
                            await axiosClient.delete(`/api/movies/${m.id}`);
                            await loadConsoleData();
                            setOpSuccess('Movie removed.');
                          } catch (err) {
                            setOpError(err.message);
                          }
                        }}
                      >
                        <FaTrashAlt size={12} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Tab>

          <Tab eventKey="theatres" title={`Theaters (${theatres.length})`}>
            <Form
              onSubmit={async (e) => {
                e.preventDefault();
                setOpError('');
                setOpSuccess('');
                try {
                  await axiosClient.post('/api/theatres', theatreForm);
                  setTheatreForm({ ...theatreForm, name: '', location: '' });
                  await loadConsoleData();
                  setOpSuccess('Theater added successfully!');
                } catch (err) {
                  setOpError(err.message);
                }
              }}
              className="border-bottom pb-3 mb-3"
            >
              <Row className="g-2">
                <Col md={4}>
                  <Form.Control
                    placeholder="Theater Name"
                    value={theatreForm.name}
                    onChange={(e) => setTheatreForm({ ...theatreForm, name: e.target.value })}
                    required
                  />
                </Col>
                <Col md={4}>
                  <Form.Control
                    placeholder="Area / Address"
                    value={theatreForm.location}
                    onChange={(e) => setTheatreForm({ ...theatreForm, location: e.target.value })}
                    required
                  />
                </Col>
                <Col md={2}>
                  <Form.Control
                    placeholder="City"
                    value={theatreForm.city}
                    onChange={(e) => setTheatreForm({ ...theatreForm, city: e.target.value })}
                  />
                </Col>
                <Col md={2}>
                  <Button type="submit" className="btn-teal w-100">
                    Add Theater
                  </Button>
                </Col>
              </Row>
            </Form>
            <Table responsive hover size="sm">
              <thead>
                <tr>
                  <th>Theater</th>
                  <th>Location</th>
                  <th>City</th>
                  <th>Screens</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {theatres.map((t) => (
                  <tr key={t.id}>
                    <td className="fw-semibold">{t.name}</td>
                    <td>{t.location}</td>
                    <td>{t.city}</td>
                    <td>{t.screens_count}</td>
                    <td className="text-end">
                      <Button
                        size="sm"
                        variant="outline-danger"
                        onClick={async () => {
                          await axiosClient.delete(`/api/theatres/${t.id}`);
                          await loadConsoleData();
                        }}
                      >
                        <FaTrashAlt size={12} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Tab>

          <Tab eventKey="shows" title={`Showtimes (${shows.length})`}>
            <Form
              onSubmit={async (e) => {
                e.preventDefault();
                setOpError('');
                setOpSuccess('');
                try {
                  await axiosClient.post('/api/shows', showForm);
                  await loadConsoleData();
                  setOpSuccess('Showtime scheduled successfully!');
                } catch (err) {
                  setOpError(err.message);
                }
              }}
              className="border-bottom pb-3 mb-3"
            >
              <Row className="g-2">
                <Col md={3}>
                  <Form.Select
                    value={showForm.movie_id}
                    onChange={(e) => setShowForm({ ...showForm, movie_id: e.target.value })}
                  >
                    {movies.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </Form.Select>
                </Col>
                <Col md={3}>
                  <Form.Select
                    value={showForm.theatre_id}
                    onChange={(e) => setShowForm({ ...showForm, theatre_id: e.target.value })}
                  >
                    {theatres.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </Form.Select>
                </Col>
                <Col md={2}>
                  <Form.Control
                    type="date"
                    value={showForm.show_date}
                    onChange={(e) => setShowForm({ ...showForm, show_date: e.target.value })}
                  />
                </Col>
                <Col md={2}>
                  <Form.Control
                    value={showForm.show_time}
                    onChange={(e) => setShowForm({ ...showForm, show_time: e.target.value })}
                    placeholder="18:30"
                  />
                </Col>
                <Col md={2}>
                  <Button type="submit" className="btn-teal w-100">
                    Schedule
                  </Button>
                </Col>
              </Row>
            </Form>
            <Table responsive hover size="sm">
              <thead>
                <tr>
                  <th>Movie</th>
                  <th>Theater</th>
                  <th>Date &amp; Time</th>
                  <th>Price</th>
                  <th>Available</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shows.map((s) => (
                  <tr key={s.id}>
                    <td className="fw-semibold">{s.movie_title}</td>
                    <td>{s.theatre_name}</td>
                    <td>
                      {s.show_date} · {s.show_time}
                    </td>
                    <td>₹{s.price}</td>
                    <td>
                      {s.available_seats}/{s.total_seats}
                    </td>
                    <td className="text-end">
                      <Button
                        size="sm"
                        variant="outline-danger"
                        onClick={async () => {
                          await axiosClient.delete(`/api/shows/${s.id}`);
                          await loadConsoleData();
                        }}
                      >
                        <FaTrashAlt size={12} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Tab>

          <Tab eventKey="bookings" title={`Bookings (${bookings.length})`}>
            <Table responsive hover size="sm">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Guest</th>
                  <th>Movie</th>
                  <th>Seats</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td className="font-monospace">{b.booking_code}</td>
                    <td>{b.user_name || b.user_email}</td>
                    <td>{b.movie_title}</td>
                    <td>{JSON.parse(b.seats_json || '[]').join(', ')}</td>
                    <td>₹{b.total_amount}</td>
                    <td>
                      <Badge bg={b.booking_status === 'cancelled' ? 'secondary' : 'success'}>
                        {b.booking_status}
                      </Badge>
                    </td>
                    <td className="text-end">
                      {b.booking_status !== 'cancelled' && (
                        <Button
                          size="sm"
                          variant="outline-danger"
                          onClick={async () => {
                            await axiosClient.patch(`/api/admin/bookings/${b.id}/cancel`);
                            await loadConsoleData();
                          }}
                        >
                          Cancel
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Tab>

          <Tab eventKey="users" title={`Users (${users.length})`}>
            <Table responsive hover size="sm">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Bookings</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="fw-semibold">{u.name}</td>
                    <td>{u.email}</td>
                    <td>{u.role}</td>
                    <td>{u.bookings_count}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Tab>

          <Tab eventKey="reviews" title={`Reviews (${reviews.length})`}>
            <Table responsive hover size="sm">
              <thead>
                <tr>
                  <th>Movie</th>
                  <th>Author</th>
                  <th>Rating</th>
                  <th>Comment</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {reviews.map((r) => (
                  <tr key={r.id}>
                    <td>{r.movie_title}</td>
                    <td>{r.author_name}</td>
                    <td>{r.rating}/5</td>
                    <td>{r.comment}</td>
                    <td>{r.status}</td>
                    <td className="text-end d-flex justify-content-end gap-1">
                      <Button
                        size="sm"
                        variant="outline-secondary"
                        onClick={async () => {
                          await axiosClient.patch(`/api/admin/reviews/${r.id}/status`, {
                            status: r.status === 'approved' ? 'hidden' : 'approved',
                          });
                          await loadConsoleData();
                        }}
                      >
                        {r.status === 'approved' ? <FaEyeSlash size={12} /> : <FaCheck size={12} />}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline-danger"
                        onClick={async () => {
                          await axiosClient.delete(`/api/admin/reviews/${r.id}`);
                          await loadConsoleData();
                        }}
                      >
                        <FaTrashAlt size={12} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Tab>
        </Tabs>
      </div>
    </Container>
  );
}
