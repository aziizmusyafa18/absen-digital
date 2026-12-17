const fs = require('fs');
const { Sequelize } = require('sequelize');
require('dotenv').config();

let sequelize;

// Railway menggunakan DATABASE_URL atau MYSQL_URL
if (process.env.DATABASE_URL || process.env.MYSQL_URL) {
  const dbUrl = process.env.DATABASE_URL || process.env.MYSQL_URL;
  const sslOptions = {
    require: true,
    rejectUnauthorized: true
  };
  if (process.env.DB_SSL_CA) {
    sslOptions.ca = fs.readFileSync(process.env.DB_SSL_CA, 'utf8');
  }
  sequelize = new Sequelize(dbUrl, {
    dialect: 'mysql',
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    pool: {
      max: 5,
      min: 0,
      acquire: 30000,
      idle: 10000
    },
    dialectOptions: {
      ssl: process.env.NODE_ENV === 'production' ? sslOptions : false
    }
  });
} else {
  // Local development
  sequelize = new Sequelize(
    process.env.DB_NAME,
    process.env.DB_USER,
    process.env.DB_PASSWORD,
    {
      host: process.env.DB_HOST,
      dialect: 'mysql',
      logging: process.env.NODE_ENV === 'development' ? console.log : false,
      pool: {
        max: 5,
        min: 0,
        acquire: 30000,
        idle: 10000
      }
    }
  );
}

module.exports = sequelize;
