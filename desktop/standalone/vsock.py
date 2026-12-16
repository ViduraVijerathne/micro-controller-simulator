"""Expose the guest's local HTTP service to the macOS host over virtio-vsock."""
import socket
from concurrent.futures import ThreadPoolExecutor
from threading import Thread


def relay(source, target):
    try:
        while chunk := source.recv(65536):
            target.sendall(chunk)
    except OSError:
        pass
    finally:
        try:
            target.shutdown(socket.SHUT_WR)
        except OSError:
            pass


def handle(client):
    try:
        with client, socket.create_connection(("127.0.0.1", 80), timeout=5) as backend:
            backend.settimeout(None)
            writer = Thread(target=relay, args=(client, backend), daemon=True)
            writer.start()
            relay(backend, client)
            writer.join(timeout=1)
    except OSError:
        client.close()


def serve():
    with socket.socket(socket.AF_VSOCK, socket.SOCK_STREAM) as listener:
        listener.bind((socket.VMADDR_CID_ANY, 3081))
        listener.listen(64)
        with ThreadPoolExecutor(max_workers=32) as workers:
            while True:
                client, (cid, _) = listener.accept()
                if cid == socket.VMADDR_CID_HOST:
                    workers.submit(handle, client)
                else:
                    client.close()


if __name__ == "__main__":
    serve()
