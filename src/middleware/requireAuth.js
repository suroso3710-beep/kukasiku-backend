const requireAuth = (req, res, next) => {
  if (!req.session.user) {
    return res.status(401).json({ success: false, msg: 'Unauthorized' });
  }
  next();
};

export default requireAuth;