// The one-route server the smoke check calls (task 1134). It listens on the container's loopback only, so the check
// needs no network and the container runs with `--network none`. `smoke-test.sh` starts it with `node`.
import { createServer } from 'node:http';
import process from 'node:process';

const port = Number(process.argv[2]);

createServer((request, response) => {
  response.writeHead(200, { 'content-type': 'application/json' });
  response.end(JSON.stringify({ ok: true }));
}).listen(port, '127.0.0.1');
