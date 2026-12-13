import { Container, Row, Col } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { FaFilm, FaShieldAlt } from 'react-icons/fa';

export default function Footer() {
  return (
    <footer className="bg-white border-top mt-5 py-4">
      <Container>
        <Row className="align-items-center gy-3">
          <Col md={6}>
            <div className="d-flex align-items-center gap-2 fw-bold text-dark">
              <FaFilm className="text-teal" />
              <span>iMovies · Ujjain, Madhya Pradesh</span>
            </div>
            <p className="text-muted small mb-0 mt-1">
              Cosmos Multiplex (Nanakheda), Treasure Bazaar Cinemas &amp; Rajshree Picture Palace (Freeganj).
            </p>
          </Col>
          <Col md={6} className="text-md-end small">
            <div className="d-inline-flex flex-wrap gap-3 align-items-center">
              <Link to="/" className="text-decoration-none text-muted">
                Movies
              </Link>
              <Link to="/theaters" className="text-decoration-none text-muted">
                Theaters
              </Link>
              <Link to="/bookings" className="text-decoration-none text-muted">
                Tickets
              </Link>
              <Link to="/admin" className="text-decoration-none text-muted d-inline-flex align-items-center gap-1">
                <FaShieldAlt size={12} />
                <span>Admin Console</span>
              </Link>
            </div>
          </Col>
        </Row>
      </Container>
    </footer>
  );
}
