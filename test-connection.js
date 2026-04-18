import mongoose from 'mongoose';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI;

console.log('🔍 MongoDB Connection Test');
console.log('==========================\n');
console.log('Connection String:', MONGODB_URI);
console.log('\nAttempting to connect...\n');

mongoose.connect(MONGODB_URI, {
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 5000,
})
.then(() => {
  console.log('✅ SUCCESS! MongoDB Connected');
  console.log('Database:', mongoose.connection.db.databaseName);
  console.log('Host:', mongoose.connection.host);
  console.log('Port:', mongoose.connection.port);
  console.log('\n📊 Connection Details:');
  console.log('- State:', mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected');
  console.log('- Collections:', Object.keys(mongoose.connection.collections).length);
  
  mongoose.connection.close();
  console.log('\n✨ Test completed successfully!');
  process.exit(0);
})
.catch((err) => {
  console.error('❌ FAILED! Connection Error:');
  console.error('Message:', err.message);
  console.error('Code:', err.code);
  console.error('\n🔧 Troubleshooting:');
  
  if (err.message.includes('ECONNREFUSED')) {
    console.error('- Connection refused (Network issue)');
  }
  if (err.message.includes('authentication failed')) {
    console.error('- Invalid credentials (Check username/password)');
  }
  if (err.message.includes('getaddrinfo')) {
    console.error('- DNS resolution failed (Check cluster address)');
  }
  if (err.message.includes('IP address')) {
    console.error('- IP not whitelisted in MongoDB Atlas');
    console.error('  Fix: Go to Network Access and add your IP');
  }
  
  process.exit(1);
});
