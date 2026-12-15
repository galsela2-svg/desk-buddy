"""AES-GCM decryption in pure Python (no packages to install in Termux). Used once every few minutes for the
small vault the phone app keeps (pwa/cloud.js), so speed does not matter. Checks the GCM tag."""
_S = [0] * 256
_R = [0] * 256


def _init():
    p = q = 1
    while True:
        p = p ^ ((p << 1) & 0xFF) ^ (0x1B if p & 0x80 else 0)
        q ^= q << 1
        q ^= q << 2
        q ^= q << 4
        q &= 0xFF
        if q & 0x80:
            q ^= 0x09
        x = q ^ ((q << 1) | (q >> 7)) & 0xFF ^ ((q << 2) | (q >> 6)) & 0xFF ^ ((q << 3) | (q >> 5)) & 0xFF ^ ((q << 4) | (q >> 4)) & 0xFF
        _S[p] = (x ^ 0x63) & 0xFF
        if p == 1:
            break
    _S[0] = 0x63


_init()


def _xt(a):
    return ((a << 1) ^ 0x1B) & 0xFF if a & 0x80 else a << 1


def _expand(key):
    nk = len(key) // 4
    nr = nk + 6
    w = [list(key[4 * i:4 * i + 4]) for i in range(nk)]
    rc = 1
    for i in range(nk, 4 * (nr + 1)):
        t = list(w[i - 1])
        if i % nk == 0:
            t = t[1:] + t[:1]
            t = [_S[b] for b in t]
            t[0] ^= rc
            rc = _xt(rc)
        elif nk > 6 and i % nk == 4:
            t = [_S[b] for b in t]
        w.append([w[i - nk][j] ^ t[j] for j in range(4)])
    return [sum(w[4 * r:4 * r + 4], []) for r in range(nr + 1)]


def _enc_block(rk, blk):
    s = [b ^ k for b, k in zip(blk, rk[0])]
    nr = len(rk) - 1
    for r in range(1, nr + 1):
        s = [_S[b] for b in s]
        s = [s[(i + 4 * (i % 4)) % 16] for i in range(16)]  # shift rows (column-major state)
        if r != nr:
            n = []
            for c in range(4):
                a = s[4 * c:4 * c + 4]
                t = a[0] ^ a[1] ^ a[2] ^ a[3]
                n += [a[i] ^ t ^ _xt(a[i] ^ a[(i + 1) % 4]) for i in range(4)]
            s = n
        s = [b ^ k for b, k in zip(s, rk[r])]
    return bytes(s)


def _gmul(x, y):
    r, R = 0, 0xE1 << 120
    for i in range(127, -1, -1):
        if (y >> i) & 1:
            r ^= x
        x = (x >> 1) ^ R if x & 1 else x >> 1
    return r


def decrypt(key, iv, data):
    """key 16/24/32 bytes, iv 12 bytes, data = ciphertext + 16-byte tag (WebCrypto layout). Raises ValueError on a bad tag."""
    rk = _expand(key)
    ct, tag = data[:-16], data[-16:]
    H = int.from_bytes(_enc_block(rk, bytes(16)), 'big')
    j0 = iv + b'\x00\x00\x00\x01'
    out = bytearray()
    for i in range(0, len(ct), 16):
        ctr = iv + (2 + i // 16).to_bytes(4, 'big')
        ks = _enc_block(rk, ctr)
        out += bytes(a ^ b for a, b in zip(ct[i:i + 16], ks))
    g = 0
    for i in range(0, len(ct), 16):
        g = _gmul(g ^ int.from_bytes(ct[i:i + 16].ljust(16, b'\0'), 'big'), H)
    g = _gmul(g ^ (len(ct) * 8), H)
    t = (g ^ int.from_bytes(_enc_block(rk, j0), 'big')).to_bytes(16, 'big')
    if t != tag:
        raise ValueError('bad tag (wrong key?)')
    return bytes(out)


def encrypt(key, iv, pt):
    """AES-GCM encrypt, returns ciphertext + 16-byte tag (WebCrypto layout)."""
    rk = _expand(key)
    H = int.from_bytes(_enc_block(rk, bytes(16)), 'big')
    j0 = iv + b'\x00\x00\x00\x01'
    ct = bytearray()
    for i in range(0, len(pt), 16):
        ks = _enc_block(rk, iv + (2 + i // 16).to_bytes(4, 'big'))
        ct += bytes(a ^ b for a, b in zip(pt[i:i + 16], ks))
    g = 0
    for i in range(0, len(ct), 16):
        g = _gmul(g ^ int.from_bytes(bytes(ct[i:i + 16]).ljust(16, b'\0'), 'big'), H)
    g = _gmul(g ^ (len(ct) * 8), H)
    return bytes(ct) + (g ^ int.from_bytes(_enc_block(rk, j0), 'big')).to_bytes(16, 'big')
