const net = require('net');
const { SocksClient } = require('socks');
const { Mutex } = require('async-mutex');

const TARGET_SERVER = '';
const TARGET_PORT = 25565;
const PROXY_LIST = [
    { host: '', port: , username: '', password: '', activeConnections: 0 },
    { host: '', port: , username: '', password: '', activeConnections: 0 }
];

const proxyMutex = new Mutex();

const server = net.createServer(async (clientSocket) => {
    let selectedProxy = null;
    let releaseMutex = null;

    try {
        releaseMutex = await proxyMutex.acquire();

        selectedProxy = PROXY_LIST.reduce((best, current) => {
            if (current.activeConnections < 3) {
                if (!best || current.activeConnections < best.activeConnections) {
                    return current;
                }
            }
            return best;
        }, null);

        if (!selectedProxy) {
            console.log('Нет свободных прокси (все заняты)');
            clientSocket.end();
            return;
        }

        selectedProxy.activeConnections++;
        console.log(`[${selectedProxy.host}:${selectedProxy.port}] Новое подключение (${selectedProxy.activeConnections}/3)`);

        const { socket: remoteSocket } = await SocksClient.createConnection({
            proxy: {
                host: selectedProxy.host,
                port: selectedProxy.port,
                type: 5,
                userId: selectedProxy.username,
                password: selectedProxy.password
            },
            command: 'connect',
            destination: {
                host: TARGET_SERVER,
                port: TARGET_PORT
            }
        });

        clientSocket.pipe(remoteSocket).on('error', () => cleanup());
        remoteSocket.pipe(clientSocket).on('error', () => cleanup());

        const cleanup = () => {
            if (selectedProxy) {
                selectedProxy.activeConnections--;
                console.log(`[${selectedProxy.host}:${selectedProxy.port}] Отключение (${selectedProxy.activeConnections}/3)`);
            }

            if (releaseMutex) releaseMutex();

            if (!clientSocket.destroyed) clientSocket.destroy();
            if (!remoteSocket.destroyed) remoteSocket.destroy();
        };

        clientSocket.once('close', cleanup);
        clientSocket.once('error', cleanup);
        remoteSocket.once('close', cleanup);
        remoteSocket.once('error', cleanup);

    } catch (err) {
        console.error('Ошибка:', err.message);
        if (selectedProxy) selectedProxy.activeConnections--;
        if (releaseMutex) releaseMutex();
        if (clientSocket && !clientSocket.destroyed) clientSocket.end();
    }
});

server.listen(25565, '127.0.0.1', () => {
    console.log('Прокси-сервер запущен на 127.0.0.1:25565');
});