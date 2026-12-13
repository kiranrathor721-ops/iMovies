import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Container, Nav, Navbar, Dropdown, Button } from 'react-bootstrap';
import {
  FaFilm,
  FaTicketAlt,
  FaHeart,
  FaUserCircle,
  FaSignOutAlt,
  FaShieldAlt,
  FaMapMarkerAlt,
} from 'react-icons/fa';
import { useAuth } from '../context/AuthContext.jsx';

export default function Header() {
  const { user, favoriteIds, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <Navbar expand="lg" bg="white" className="border-bottom sticky-top py-2">
      <Container>
        <Navbar.Brand as={Link} to="/" className="d-flex align-items-center gap-2 fw-bold text-dark">
          <span
            className="d-inline-flex align-items-center justify-content-center rounded-3 text-white"
            style={{ width: 34, height: 34, backgroundColor: '#0F766E' }}
          >
            <FaFilm size={16} />
          </span>
          <span className="fs-5 tracking-tight">iMovies</span>
          <span className="d-none d-sm-inline-flex align-items-center gap-1 text-muted small fw-normal ms-2">
            <FaMapMarkerAlt size={12} className="text-teal" />
            Ujjain
          </span>
        </Navbar.Brand>

        <Navbar.Toggle aria-controls="imovies-nav" />
        <Navbar.Collapse id="imovies-nav">
          <Nav className="me-auto ms-lg-3 gap-lg-2">
            <Nav.Link as={NavLink} to="/" end className="fw-medium">
              Movies
            </Nav.Link>
            <Nav.Link as={NavLink} to="/theaters" className="fw-medium">
              Theaters
            </Nav.Link>
            <Nav.Link as={NavLink} to="/bookings" className="fw-medium d-flex align-items-center gap-1">
              <FaTicketAlt size={13} />
              <span>My Tickets</span>
            </Nav.Link>
            <Nav.Link as={NavLink} to="/watchlist" className="fw-medium d-flex align-items-center gap-1">
              <FaHeart size={13} />
              <span>Watchlist{favoriteIds.length > 0 ? ` (${favoriteIds.length})` : ''}</span>
            </Nav.Link>
            <Nav.Link as={NavLink} to="/admin" className="fw-medium d-flex align-items-center gap-1">
              <FaShieldAlt size={13} />
              <span>Admin</span>
            </Nav.Link>
          </Nav>

          <div className="d-flex align-items-center gap-2 mt-2 mt-lg-0">
            {user ? (
              <Dropdown align="end">
                <Dropdown.Toggle variant="light" className="border d-flex align-items-center gap-2 rounded-3">
                  <FaUserCircle size={18} className="text-teal" />
                  <span className="fw-semibold">{user.name.split(' ')[0]}</span>
                </Dropdown.Toggle>
                <Dropdown.Menu>
                  <Dropdown.Header>
                    <div className="fw-semibold text-dark">{user.name}</div>
                    <div className="small text-muted">{user.email}</div>
                  </Dropdown.Header>
                  <Dropdown.Item as={Link} to="/profile">
                    Account Profile
                  </Dropdown.Item>
                  <Dropdown.Item as={Link} to="/bookings">
                    My Tickets &amp; Payments
                  </Dropdown.Item>
                  {user.role === 'admin' && (
                    <Dropdown.Item as={Link} to="/admin">
                      Admin Console
                    </Dropdown.Item>
                  )}
                  <Dropdown.Divider />
                  <Dropdown.Item onClick={handleLogout} className="text-danger d-flex align-items-center gap-2">
                    <FaSignOutAlt size={13} />
                    <span>Sign out</span>
                  </Dropdown.Item>
                </Dropdown.Menu>
              </Dropdown>
            ) : (
              <>
                <Button as={Link} to="/login" variant="outline-secondary" size="sm" className="px-3 rounded-3">
                  Sign in
                </Button>
                <Button as={Link} to="/register" size="sm" className="btn-teal px-3 rounded-3">
                  Create account
                </Button>
              </>
            )}
          </div>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}
