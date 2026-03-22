module.exports = {
  apps: [{
    name: 'paygate',
    script: 'dist/index.js',
    cwd: '/Users/noc/operations/paygate',
    env: {
      NODE_ENV: 'production',
      PORT: 3885,
    },
    instances: 1,
    autorestart: true,
    max_memory_restart: '256M',
    error_file: '/Users/noc/.pm2/logs/paygate-error.log',
    out_file: '/Users/noc/.pm2/logs/paygate-out.log',
  }],
};
