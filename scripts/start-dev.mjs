import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const run = (command, args) => spawnSync(command, args, { stdio: 'inherit' });
const compose = run('docker', ['compose', 'up', '-d', 'mongo']);
let localMongo;

if (compose.error || compose.status !== 0) {
  const localMongoCheck = spawnSync('mongod', ['--version'], { stdio: 'ignore' });
  if (localMongoCheck.error || localMongoCheck.status !== 0) {
    console.error('MongoDB is unavailable. Start Docker Desktop or install mongod, then retry.');
    process.exit(1);
  }

  mkdirSync('server/data/mongo', { recursive: true });
  localMongo = spawn('mongod', [
    '--dbpath', 'server/data/mongo',
    '--logpath', 'server/data/mongo.log',
    '--bind_ip', '127.0.0.1',
    '--port', '27018',
    '--unixSocketPrefix', 'server/data/mongo',
  ], { stdio: 'ignore' });
  await new Promise((resolve) => setTimeout(resolve, 1200));
  if (localMongo.exitCode !== null) {
    console.error('Could not start the local MongoDB process. See server/data/mongo.log.');
    process.exit(1);
  }
  console.log('Docker is unavailable; using the local mongod installation.');
}

const apps = spawn('npx', [
  'concurrently', '-k', '-n', 'api,web', '-c', 'blue,green',
  'npm run dev --prefix server',
  'npm run dev --prefix client',
], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: {
    ...process.env,
    ...(localMongo ? { MONGODB_URI: 'mongodb://127.0.0.1:27018/service_usage' } : {}),
  },
});

const stop = () => {
  apps.kill('SIGTERM');
  localMongo?.kill('SIGTERM');
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
apps.on('exit', (code) => {
  localMongo?.kill('SIGTERM');
  process.exit(code ?? 0);
});
