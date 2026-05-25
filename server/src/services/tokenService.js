import jwt from 'jsonwebtoken';

export function signToken(user) {
  return jwt.sign(
    {
      id: user._id.toString(),
      role: user.role
    },
    process.env.JWT_SECRET || 'dev-secret',
    { expiresIn: '7d' }
  );
}

export function sanitizeUser(user) {
  const plain = typeof user.toObject === 'function' ? user.toObject() : user;
  const { passwordHash, otpHash, ...safeUser } = plain;
  return safeUser;
}
