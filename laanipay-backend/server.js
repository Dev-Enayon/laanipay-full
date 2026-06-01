app.use(cors({
  origin: function(origin, callback) {
    const allowed = [
      'https://laanipay-full.vercel.app',
      'http://localhost:3000',
      'http://localhost:5500',
      'http://127.0.0.1:5500'
    ];
    // Strip trailing slash and check
    const clean = origin ? origin.replace(/\/$/, '') : '';
    if (!origin || allowed.includes(clean)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));