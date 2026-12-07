// Pure-JS bcryptjs works identically to bcrypt across all OSes and Vercel
// serverless runtimes without native C++ addon compilation or ABI issues.
const bcrypt = require('bcryptjs');

module.exports = bcrypt;
