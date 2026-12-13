#!/usr/bin/env python3
"""Single-name UDP DNS fixture. Run only in the loopback-only rehearsal namespace."""

import pathlib
import socket
import struct
import sys

qname = b'\x0d_rasad-verify\x0cexample-shop\x04test\x00'
question = qname + b'\x00\x10\x00\x01'
root = pathlib.Path(sys.argv[1])
with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as server:
    server.bind(('127.0.0.1', 53))
    (root / 'ready').touch(exist_ok=False)
    while True:
        request, address = server.recvfrom(512)
        if len(request) < 12 or request[4:6] != b'\x00\x01':
            continue
        accepted = request[12:] == question
        answer = b''
        if accepted:
            value = (root / 'txt').read_bytes().strip()
            if value and len(value) < 256:
                rdata = bytes([len(value)]) + value
                answer = b'\xc0\x0c' + struct.pack('!HHIH', 16, 1, 0, len(rdata)) + rdata
        flags = 0x8500 | (0 if accepted else 3)
        header = request[:2] + struct.pack('!HHHHH', flags, 1, bool(answer), 0, 0)
        server.sendto(header + request[12:] + answer, address)
