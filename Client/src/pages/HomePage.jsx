import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Container, Row, Col, Form, InputGroup, Button, Card, Spinner, Alert } from 'react-bootstrap';
import { FaSearch, FaStar, FaClock, FaHeart, FaRegHeart, FaTicketAlt } from 'react-icons/fa';
import axiosClient from '../api/axiosClient.js';
import PosterImage from '../components/PosterImage.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function HomePage() {
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [genre, setGenre] = useState('All');
  const [language, setLanguage] = useState('All');
  const { favoriteIds, toggleFavorite } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const { data } = await axiosClient.get('/api/movies', {
          params: { genre, language, search },
        });
        if (active) setMovies(data.movies || []);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    const timer = setTimeout(load, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [genre, language, search]);

  const featured = movies.find((m) => m.is_featured) || movies[0];
  const genres = ['All', 'Sci-Fi', 'Action', 'Drama', 'Noir Drama', 'Mystery'];
  const languages = ['All', 'Hindi', 'English', 'Japanese'];

  const handleToggleFav = async (movieId) => {
    const res = await toggleFavorite(movieId);
    if (res?.requiresAuth) {
      navigate('/login');
    }
  };

  return (
    <Container className="py-4">
      {featured && (
        <div className="imovies-card overflow-hidden mb-4">
          <Row className="g-0 align-items-center">
            <Col lg={7} className="p-4 p-lg-5">
              <div className="text-uppercase small fw-bold text-teal mb-2" style={{ letterSpacing: '0.08em' }}>
                Featured in Ujjain · {featured.format_tags}
              </div>
              <h1 className="font-display display-5 fw-bold text-dark mb-3">{featured.title}</h1>
              <p className="text-muted mb-4">{featured.synopsis}</p>
              <div className="d-flex flex-wrap align-items-center gap-3 small text-muted mb-4">
                <span className="d-inline-flex align-items-center gap-1 fw-semibold text-dark">
                  <FaStar className="text-warning" /> {featured.rating.toFixed(1)}
                </span>
                <span>{featured.genre}</span>
                <span>{featured.language}</span>
                <span className="d-inline-flex align-items-center gap-1">
                  <FaClock /> {featured.duration_mins} min
                </span>
              </div>
              <div className="d-flex flex-wrap gap-2">
                <Button as={Link} to={`/movies/${featured.id}`} className="btn-teal px-4 py-2 rounded-3">
                  <FaTicketAlt className="me-2" />
                  Book Tickets
                </Button>
                <Button as={Link} to="/theaters" variant="outline-secondary" className="px-4 py-2 rounded-3">
                  Ujjain Showtimes
                </Button>
              </div>
            </Col>
            <Col lg={5}>
              <PosterImage
                src={featured.backdrop_url || featured.poster_url}
                alt={featured.title}
                className="w-100"
                style={{ height: 340 }}
              />
            </Col>
          </Row>
        </div>
      )}

      <div className="imovies-card p-3 mb-4">
        <Row className="g-2 align-items-center">
          <Col md={5}>
            <InputGroup>
              <InputGroup.Text className="bg-white border-end-0 text-muted">
                <FaSearch size={14} />
              </InputGroup.Text>
              <Form.Control
                type="search"
                placeholder="Search movies, directors, or cast..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="border-start-0"
              />
            </InputGroup>
          </Col>
          <Col sm={6} md={4}>
            <Form.Select value={genre} onChange={(e) => setGenre(e.target.value)}>
              {genres.map((g) => (
                <option key={g} value={g}>
                  Genre: {g}
                </option>
              ))}
            </Form.Select>
          </Col>
          <Col sm={6} md={3}>
            <Form.Select value={language} onChange={(e) => setLanguage(e.target.value)}>
              {languages.map((l) => (
                <option key={l} value={l}>
                  Language: {l}
                </option>
              ))}
            </Form.Select>
          </Col>
        </Row>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {loading ? (
        <div className="text-center py-5">
          <Spinner animation="border" variant="success" />
        </div>
      ) : movies.length === 0 ? (
        <div className="imovies-card p-5 text-center text-muted">
          No movies match your selected filters. Try clearing search or choosing &ldquo;All&rdquo;.
        </div>
      ) : (
        <Row xs={1} sm={2} md={3} lg={4} className="g-4">
          {movies.map((movie) => {
            const isFav = favoriteIds.includes(movie.id);
            return (
              <Col key={movie.id}>
                <Card className="imovies-card movie-poster-card h-100 overflow-hidden">
                  <div className="position-relative">
                    <Link to={`/movies/${movie.id}`}>
                      <PosterImage
                        src={movie.poster_url}
                        alt={movie.title}
                        className="w-100"
                        style={{ height: 320 }}
                      />
                    </Link>
                    <Button
                      variant="light"
                      size="sm"
                      onClick={() => handleToggleFav(movie.id)}
                      aria-label={isFav ? 'Remove from watchlist' : 'Add to watchlist'}
                      className="position-absolute top-0 end-0 m-2 rounded-circle border shadow-sm"
                      style={{ width: 34, height: 34, padding: 0 }}
                    >
                      {isFav ? <FaHeart className="text-danger" /> : <FaRegHeart className="text-dark" />}
                    </Button>
                  </div>
                  <Card.Body className="d-flex flex-column">
                    <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                      <Card.Title className="fs-6 fw-bold mb-0">
                        <Link to={`/movies/${movie.id}`} className="text-decoration-none text-dark">
                          {movie.title}
                        </Link>
                      </Card.Title>
                      <span className="small fw-semibold text-dark d-inline-flex align-items-center gap-1">
                        <FaStar className="text-warning" size={12} />
                        {movie.rating.toFixed(1)}
                      </span>
                    </div>
                    <div className="small text-muted mb-3">
                      {movie.genre} · {movie.language} · {movie.duration_mins}m
                    </div>
                    <Button
                      as={Link}
                      to={`/movies/${movie.id}`}
                      className="btn-teal btn-sm w-100 mt-auto rounded-3"
                    >
                      Select Showtime
                    </Button>
                  </Card.Body>
                </Card>
              </Col>
            );
          })}
        </Row>
      )}
    </Container>
  );
}
