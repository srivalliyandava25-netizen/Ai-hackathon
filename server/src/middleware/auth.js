import jwt from 'jsonwebtoken';

function attachUserFromToken(req, res) {
  const authorization = req.get('authorization') || '';
  const match = authorization.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    res.status(401).json({ error: 'A valid Bearer token is required' });
    return false;
  }

  if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET is not configured');
    res.status(500).json({ error: 'Authentication is not configured' });
    return false;
  }

  try {
    const payload = jwt.verify(match[1], process.env.JWT_SECRET);
    if (!payload || typeof payload !== 'object' || typeof payload.userId !== 'string') {
      res.status(401).json({ error: 'Invalid authentication token' });
      return false;
    }

    req.user = {
      userId: payload.userId,
      email: payload.email,
      name: payload.name,
    };
    return true;
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ error: 'Invalid or expired authentication token' });
      return false;
    }

    console.error('Token verification failed:', error);
    res.status(500).json({ error: 'Authentication could not be completed' });
    return false;
  }
}

export function requireAuth(req, res, next) {
  if (attachUserFromToken(req, res)) next();
}

export function optionalAuth(req, res, next) {
  if (!req.get('authorization')) {
    next();
    return;
  }

  if (attachUserFromToken(req, res)) next();
}
