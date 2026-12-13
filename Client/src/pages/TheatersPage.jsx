import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Container, Row, Col, Button, Spinner, Alert } from 'react-bootstrap';
import { FaMapMarkerAlt, FaFilm } from 'react-icons/fa';
import axiosClient from '../api/axiosClient.js';

export default function TheatersPage() {
  const [theatres, setTheatres] = useState([]);
  const [shows, setShows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [tRes, sRes] = await Promise.all([
          axiosClient.get('/api/theatres'),
          axiosClient.get('/api/shows'),
        ]);
        if (!active) return;
        setTheatres(tRes.data.theatres || []);
        setShows(sRes.data.shows || []);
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
  }, []);

  if (loading) {
    return (
      <Container className="py-5 text-center">
        <Spinner animation="border" variant="success" />
      </Container>
    );
  }

  return (
    <Container className="py-4">
      <div className="mb-4">
        <h1 className="font-display display-6 fw-bold mb-1">Cinema Venues in Ujjain</h1>
        <p className="text-muted mb-0">
          Live showtimes and screen availability across Nanakheda and Freeganj multiplexes.
        </p>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      <Row className="g-4">
        {theatres.map((theatre) => {
          const venueShows = shows.filter((s) => s.theatre_id === theatre.id).slice(0, 6);
          return (
            <Col md={12} key={theatre.id}>
              <div className="imovies-card p-4">
                <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
                  <div>
                    <h2 className="h5 fw-bold mb-1">{theatre.name}</h2>
                    <div className="small text-muted d-flex align-items-center gap-1">
                      <FaMapMarkerAlt className="text-teal" />
                      {theatre.location}, {theatre.city} · {theatre.screens_count} Screens
                    </div>
                  </div>
                  <div className="small text-muted">{theatre.amenities}</div>
                </div>

                {venueShows.length === 0 ? (
                  <div className="small text-muted">No upcoming shows listed.</div>
                ) : (
                  <div className="d-flex flex-wrap gap-2">
                    {venueShows.map((s) => (
                      <Button
                        key={s.id}
                        as={Link}
                        to={`/shows/${s.id}/seats`}
                        variant="outline-secondary"
                        size="sm"
                        className="rounded-3 text-start px-3 py-2"
                      >
                        <div className="fw-semibold text-dark d-flex align-items-center gap-1">
                          <FaFilm size={11} className="text-teal" /> {s.movie_title}
                        </div>
                        <div className="small text-muted">
                          {s.show_date} · {s.show_time} · ₹{s.price}
                        </div>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            </Col>
          );
        })}
      </Row>
    </Container>
  );
}
