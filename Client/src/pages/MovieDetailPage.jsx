import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Container, Row, Col, Button, Form, Alert, Spinner, ListGroup } from 'react-bootstrap';
import { FaStar, FaClock, FaCalendarAlt, FaMapMarkerAlt, FaHeart, FaRegHeart, FaArrowLeft } from 'react-icons/fa';
import axiosClient from '../api/axiosClient.js';
import PosterImage from '../components/PosterImage.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function MovieDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, favoriteIds, toggleFavorite } = useAuth();

  const [movie, setMovie] = useState(null);
  const [shows, setShows] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewMsg, setReviewMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [movieRes, showsRes, reviewsRes] = await Promise.all([
          axiosClient.get(`/api/movies/${id}`),
          axiosClient.get('/api/shows', { params: { movieId: id } }),
          axiosClient.get(`/api/reviews/movie/${id}`),
        ]);
        if (!active) return;
        setMovie(movieRes.data.movie);
        const list = showsRes.data.shows || [];
        setShows(list);
        if (list.length > 0) {
          setSelectedDate(list[0].show_date);
        }
        setReviews(reviewsRes.data.reviews || []);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <Container className="py-5 text-center">
        <Spinner animation="border" variant="success" />
      </Container>
    );
  }

  if (error || !movie) {
    return (
      <Container className="py-5">
        <Alert variant="danger">{error || 'Movie not found.'}</Alert>
        <Button as={Link} to="/" variant="outline-secondary">
          Back to Movies
        </Button>
      </Container>
    );
  }

  const dates = Array.from(new Set(shows.map((s) => s.show_date)));
  const visibleShows = selectedDate ? shows.filter((s) => s.show_date === selectedDate) : shows;
  const showsByTheatre = visibleShows.reduce((acc, s) => {
    const key = s.theatre_id;
    if (!acc[key]) {
      acc[key] = {
        theatreName: s.theatre_name,
        theatreLocation: s.theatre_location,
        theatreCity: s.theatre_city,
        items: [],
      };
    }
    acc[key].items.push(s);
    return acc;
  }, {});

  const isFav = favoriteIds.includes(movie.id);

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    setSubmitting(true);
    setReviewMsg('');
    try {
      const { data } = await axiosClient.post('/api/reviews', {
        movieId: movie.id,
        rating,
        comment,
      });
      setReviews((prev) => [data.review, ...prev]);
      setComment('');
      setReviewMsg('Your review has been published.');
    } catch (err) {
      setReviewMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Container className="py-4">
      <div className="mb-3">
        <Link to="/" className="text-decoration-none text-muted small d-inline-flex align-items-center gap-1">
          <FaArrowLeft size={12} /> Back to Movies
        </Link>
      </div>

      <div className="imovies-card p-4 mb-4">
        <Row className="g-4 align-items-start">
          <Col md={4} lg={3}>
            <PosterImage
              src={movie.poster_url}
              alt={movie.title}
              className="w-100 rounded-3 border"
              style={{ height: 340 }}
            />
          </Col>
          <Col md={8} lg={9}>
            <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
              <h1 className="font-display display-6 fw-bold mb-0">{movie.title}</h1>
              <Button
                variant="outline-secondary"
                size="sm"
                onClick={async () => {
                  const res = await toggleFavorite(movie.id);
                  if (res?.requiresAuth) navigate('/login');
                }}
                className="d-inline-flex align-items-center gap-2 rounded-3"
              >
                {isFav ? <FaHeart className="text-danger" /> : <FaRegHeart />}
                <span>{isFav ? 'Saved' : 'Watchlist'}</span>
              </Button>
            </div>
            <div className="d-flex flex-wrap gap-3 text-muted small mb-3">
              <span className="fw-semibold text-dark d-inline-flex align-items-center gap-1">
                <FaStar className="text-warning" /> {movie.rating.toFixed(1)}
              </span>
              <span>{movie.genre}</span>
              <span>{movie.language}</span>
              <span className="d-inline-flex align-items-center gap-1">
                <FaClock /> {movie.duration_mins} mins
              </span>
              <span>{movie.format_tags}</span>
            </div>
            <p className="text-secondary mb-3">{movie.synopsis}</p>
            <Row className="g-2 small text-muted">
              <Col sm={6}>
                <strong className="text-dark">Director:</strong> {movie.director}
              </Col>
              <Col sm={6}>
                <strong className="text-dark">Cast:</strong> {movie.cast_list}
              </Col>
            </Row>
          </Col>
        </Row>
      </div>

      <div className="imovies-card p-4 mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <h2 className="h5 fw-bold mb-0 d-flex align-items-center gap-2">
            <FaCalendarAlt className="text-teal" /> Select Showtime in Ujjain
          </h2>
          <div className="d-flex flex-wrap gap-2">
            {dates.map((date) => (
              <Button
                key={date}
                size="sm"
                variant={selectedDate === date ? 'success' : 'outline-secondary'}
                className={selectedDate === date ? 'btn-teal rounded-3' : 'rounded-3'}
                onClick={() => setSelectedDate(date)}
              >
                {date}
              </Button>
            ))}
          </div>
        </div>

        {Object.keys(showsByTheatre).length === 0 ? (
          <div className="text-muted py-3">No showtimes scheduled for this date.</div>
        ) : (
          <ListGroup variant="flush">
            {Object.entries(showsByTheatre).map(([theatreId, group]) => (
              <ListGroup.Item key={theatreId} className="px-0 py-3">
                <div className="fw-bold text-dark">{group.theatreName}</div>
                <div className="small text-muted mb-2 d-flex align-items-center gap-1">
                  <FaMapMarkerAlt size={12} className="text-teal" />
                  {group.theatreLocation}, {group.theatreCity}
                </div>
                <div className="d-flex flex-wrap gap-2">
                  {group.items.map((show) => (
                    <Button
                      key={show.id}
                      as={Link}
                      to={`/shows/${show.id}/seats`}
                      variant="outline-success"
                      className="btn-outline-teal rounded-3 text-start px-3 py-2"
                    >
                      <div className="fw-bold">{show.show_time}</div>
                      <div style={{ fontSize: 11 }} className="opacity-75">
                        {show.screen_name} · ₹{show.price} · {show.available_seats} free
                      </div>
                    </Button>
                  ))}
                </div>
              </ListGroup.Item>
            ))}
          </ListGroup>
        )}
      </div>

      <div className="imovies-card p-4">
        <h2 className="h5 fw-bold mb-3">Audience Reviews ({reviews.length})</h2>
        <Form onSubmit={handleReviewSubmit} className="mb-4 pb-3 border-bottom">
          <Row className="g-2 align-items-end">
            <Col sm={3}>
              <Form.Label className="small fw-semibold">Rating</Form.Label>
              <Form.Select value={rating} onChange={(e) => setRating(Number(e.target.value))}>
                <option value={5}>5 Stars — Excellent</option>
                <option value={4}>4 Stars — Great</option>
                <option value={3}>3 Stars — Good</option>
                <option value={2}>2 Stars — Fair</option>
                <option value={1}>1 Star — Poor</option>
              </Form.Select>
            </Col>
            <Col sm={7}>
              <Form.Label className="small fw-semibold">Your Review</Form.Label>
              <Form.Control
                type="text"
                placeholder="Share what you thought of the film..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                required
              />
            </Col>
            <Col sm={2}>
              <Button type="submit" disabled={submitting} className="btn-teal w-100 rounded-3">
                {submitting ? 'Posting...' : 'Post'}
              </Button>
            </Col>
          </Row>
          {reviewMsg && <div className="small text-teal mt-2">{reviewMsg}</div>}
        </Form>

        {reviews.length === 0 ? (
          <div className="text-muted small">Be the first viewer in Ujjain to review {movie.title}.</div>
        ) : (
          <ListGroup variant="flush">
            {reviews.map((rev) => (
              <ListGroup.Item key={rev.id} className="px-0 py-3">
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <strong className="text-dark">{rev.author_name}</strong>
                  <span className="small fw-semibold text-warning">
                    {'★'.repeat(rev.rating)}
                    {'☆'.repeat(5 - rev.rating)}
                  </span>
                </div>
                <p className="mb-0 text-secondary small">{rev.comment}</p>
              </ListGroup.Item>
            ))}
          </ListGroup>
        )}
      </div>
    </Container>
  );
}
