import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Container, Row, Col, Card, Button, Spinner, Alert } from 'react-bootstrap';
import { FaHeart, FaStar, FaTrashAlt } from 'react-icons/fa';
import axiosClient from '../api/axiosClient.js';
import PosterImage from '../components/PosterImage.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function WatchlistPage() {
  const { user, toggleFavorite } = useAuth();
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const { data } = await axiosClient.get('/api/favorites');
        if (active) setMovies(data.movies || []);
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
  }, [user]);

  const handleRemove = async (movieId) => {
    await toggleFavorite(movieId);
    setMovies((prev) => prev.filter((m) => m.id !== movieId));
  };

  if (!user) {
    return (
      <Container className="py-5 text-center">
        <div className="imovies-card p-5 mx-auto" style={{ maxWidth: 480 }}>
          <FaHeart size={30} className="text-teal mb-3" />
          <h1 className="h4 fw-bold mb-2">Sign in to view your watchlist</h1>
          <p className="text-muted small mb-4">Save films you want to catch in Ujjain theaters.</p>
          <Button as={Link} to="/login" className="btn-teal px-4 rounded-3">
            Sign in
          </Button>
        </div>
      </Container>
    );
  }

  return (
    <Container className="py-4">
      <h1 className="font-display display-6 fw-bold mb-4">Saved Watchlist</h1>
      {error && <Alert variant="danger">{error}</Alert>}

      {loading ? (
        <div className="text-center py-5">
          <Spinner animation="border" variant="success" />
        </div>
      ) : movies.length === 0 ? (
        <div className="imovies-card p-5 text-center">
          <p className="text-muted mb-3">Your watchlist is empty.</p>
          <Button as={Link} to="/" className="btn-teal rounded-3">
            Explore Movies
          </Button>
        </div>
      ) : (
        <Row xs={1} sm={2} md={3} lg={4} className="g-4">
          {movies.map((m) => (
            <Col key={m.id}>
              <Card className="imovies-card h-100 overflow-hidden">
                <Link to={`/movies/${m.id}`}>
                  <PosterImage src={m.poster_url} alt={m.title} className="w-100" style={{ height: 300 }} />
                </Link>
                <Card.Body className="d-flex flex-column">
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                    <Card.Title className="fs-6 fw-bold mb-0">{m.title}</Card.Title>
                    <span className="small fw-semibold d-inline-flex align-items-center gap-1">
                      <FaStar className="text-warning" size={12} /> {Number(m.rating).toFixed(1)}
                    </span>
                  </div>
                  <div className="small text-muted mb-3">
                    {m.genre} · {m.language}
                  </div>
                  <div className="d-flex gap-2 mt-auto">
                    <Button as={Link} to={`/movies/${m.id}`} className="btn-teal btn-sm flex-grow-1 rounded-3">
                      Book
                    </Button>
                    <Button
                      variant="outline-danger"
                      size="sm"
                      onClick={() => handleRemove(m.id)}
                      aria-label="Remove from watchlist"
                      className="rounded-3"
                    >
                      <FaTrashAlt size={13} />
                    </Button>
                  </div>
                </Card.Body>
              </Card>
            </Col>
          ))}
        </Row>
      )}
    </Container>
  );
}
