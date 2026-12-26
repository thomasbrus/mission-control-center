import micropython
import ustruct
import uselect
from usys import stdin, stdout
from pybricks.parameters import Color, Port, Stop
from pybricks.pupdevices import DCMotor, Motor
from pybricks.tools import StopWatch, wait

_pup = __import__("pybricks.pupdevices", None, None, ("*",))
ForceSensor = getattr(_pup, "ForceSensor", None)
ColorSensor = getattr(_pup, "ColorSensor", None)
UltrasonicSensor = getattr(_pup, "UltrasonicSensor", None)
ColorDistanceSensor = getattr(_pup, "ColorDistanceSensor", None)

PROTOCOL_VERSION = 1
RUNTIME_HASH = 0x00000000
WATCHDOG_TIMEOUT_MS = 500

FRAME_SYNC = 0xAA

OP_PING = 0x01
OP_SHUTDOWN = 0x10
OP_LIGHT_ON = 0x20
OP_LIGHT_OFF = 0x21
OP_MOTOR_RUN = 0x30
OP_MOTOR_DC = 0x31
OP_MOTOR_STOP = 0x32
OP_MOTOR_RUN_ANGLE = 0x33
OP_MOTOR_RESET_ANGLE = 0x34
OP_MOTOR_TRACK_TARGET = 0x35
OP_MOTOR_RUN_TARGET = 0x36
OP_MOTOR_RUN_UNTIL_STALLED = 0x37

PKT_HELLO = 0x01
PKT_ACK = 0x02
PKT_WATCHDOG = 0x03
PKT_BATTERY = 0x10
PKT_IMU = 0x11
PKT_PORT_STATE = 0x12
PKT_MOTOR_LIMITS = 0x20
PKT_MOTOR_STATE = 0x21
PKT_FORCE_SENSOR_STATE = 0x30
PKT_COLOR_SENSOR_STATE = 0x31
PKT_ULTRASONIC_SENSOR_STATE = 0x32
PKT_COLOR_DISTANCE_SENSOR_STATE = 0x33

STATUS_ACK = 0
STATUS_DONE = 1
STATUS_ERR = 2
STATUS_CANCELLED = 3

DEV_NONE = 0
DEV_MOTOR = 1
DEV_DCMOTOR = 2
DEV_FORCE_SENSOR = 3
DEV_COLOR_SENSOR = 4
DEV_ULTRASONIC_SENSOR = 5
DEV_COLOR_DISTANCE_SENSOR = 6

FLAG_STALLED = 1
FLAG_BUSY = 2

FLAG_FORCE_TOUCHED = 1
FLAG_FORCE_PRESSED = 2

COLOR_TABLE = (
    (getattr(Color, "NONE", None), 0),
    (getattr(Color, "BLACK", None), 1),
    (getattr(Color, "WHITE", None), 2),
    (getattr(Color, "RED", None), 3),
    (getattr(Color, "ORANGE", None), 4),
    (getattr(Color, "YELLOW", None), 5),
    (getattr(Color, "GREEN", None), 6),
    (getattr(Color, "CYAN", None), 7),
    (getattr(Color, "BLUE", None), 8),
    (getattr(Color, "VIOLET", None), 9),
    (getattr(Color, "MAGENTA", None), 10),
    (getattr(Color, "GRAY", None), 11),
)

STOP_MODES = (Stop.COAST, Stop.BRAKE, Stop.HOLD)

# Disable Ctrl-C (0x03) keyboard interrupt so raw binary frames cross stdin cleanly.
micropython.kbd_intr(-1)


STDOUT_TELEMETRY_HEADER = b"\xfe\xaa"


def _init_app_data():
    for mod_name in ("pybricks.messaging", "pybricks.tools"):
        try:
            mod = __import__(mod_name, None, None, ("AppData",))
            cls = getattr(mod, "AppData", None)
            if cls is not None:
                app = cls([])
                if hasattr(app, "write_bytes"):
                    return app
        except Exception:
            pass
    return None


_APP_DATA = _init_app_data()


def send_app_data(payload):
    global _APP_DATA
    if _APP_DATA is not None:
        try:
            _APP_DATA.write_bytes(payload)
            return
        except Exception:
            _APP_DATA = None
    stdout.buffer.write(STDOUT_TELEMETRY_HEADER + bytes((len(payload),)) + payload)


def _init_hub():
    candidates = (
        ("PrimeHub", 4, "ABCDEF"),
        ("InventorHub", 5, "ABCDEF"),
        ("TechnicHub", 2, "ABCD"),
        ("CityHub", 1, "AB"),
        ("MoveHub", 3, "ABCD"),
        ("EssentialHub", 6, "AB"),
    )
    hubs = __import__("pybricks.hubs", None, None, ("*",))

    for name, code, port_names in candidates:
        cls = getattr(hubs, name, None)
        if cls is not None:
            try:
                ports = tuple(getattr(Port, p) for p in port_names)
                return cls(), code, ports
            except Exception:
                pass

    cls = getattr(hubs, "ThisHub", None)
    if cls is not None:
        ports = tuple(getattr(Port, p) for p in "ABCDEF" if hasattr(Port, p))
        return cls(), 0, ports

    raise RuntimeError("No supported Pybricks hub class found")


def _probe_port(p):
    try:
        return Motor(p), DEV_MOTOR
    except Exception:
        pass
    if ForceSensor is not None:
        try:
            return ForceSensor(p), DEV_FORCE_SENSOR
        except Exception:
            pass
    if ColorSensor is not None:
        try:
            return ColorSensor(p), DEV_COLOR_SENSOR
        except Exception:
            pass
    if UltrasonicSensor is not None:
        try:
            return UltrasonicSensor(p), DEV_ULTRASONIC_SENSOR
        except Exception:
            pass
    if ColorDistanceSensor is not None:
        try:
            return ColorDistanceSensor(p), DEV_COLOR_DISTANCE_SENSOR
        except Exception:
            pass
    try:
        return DCMotor(p), DEV_DCMOTOR
    except Exception:
        pass
    return None, DEV_NONE


def _probe_ports(ports):
    devices = []
    device_types = []
    for p in ports:
        dev, dtype = _probe_port(p)
        devices.append(dev)
        device_types.append(dtype)
    return devices, device_types


def _clamp_u8(val, lo=0, hi=255):
    v = int(round(val))
    if v < lo:
        return lo
    if v > hi:
        return hi
    return v


def _clamp_u16(val, lo=0, hi=65535):
    v = int(round(val))
    if v < lo:
        return lo
    if v > hi:
        return hi
    return v


def _color_to_code(c):
    if c is None:
        return 0
    for ref, code in COLOR_TABLE:
        if ref is not None and c == ref:
            return code
    return 0


def _clamp_i16(val):
    v = int(round(val))
    if v < -32768:
        return -32768
    if v > 32767:
        return 32767
    return v


def _clamp_i32(val):
    # Pybricks MicroPython builds without long int support use 31-bit signed
    # small ints (-1073741824..1073741823), which always fit in int32.
    return int(round(val))


def _battery_pct(voltage_mv):
    # Approximate 6xAA / Li-ion range (6000mV - 8400mV)
    pct = int((voltage_mv - 6000) * 100 // 2400)
    if pct < 0:
        return 0
    if pct > 100:
        return 100
    return pct


def send_ack(seq, status, error_code=0):
    if seq != 0:
        send_app_data(ustruct.pack("<BBBB", PKT_ACK, seq, status, error_code))


def send_hello(hub_type, device_types):
    header = ustruct.pack(
        "<BBIBB",
        PKT_HELLO,
        PROTOCOL_VERSION,
        RUNTIME_HASH,
        hub_type,
        len(device_types),
    )
    send_app_data(header + bytes(device_types))


def send_battery(hub):
    try:
        mv = int(hub.battery.voltage())
    except Exception:
        mv = 0
    pct = _battery_pct(mv)
    send_app_data(ustruct.pack("<BHB", PKT_BATTERY, mv & 0xFFFF, pct))


def send_imu(hub):
    imu = getattr(hub, "imu", None)
    if imu is None:
        return
    try:
        pitch, roll = imu.tilt()
        heading = imu.heading()
        send_app_data(
            ustruct.pack(
                "<Bhhh",
                PKT_IMU,
                _clamp_i16(pitch),
                _clamp_i16(roll),
                _clamp_i16(heading),
            )
        )
    except Exception:
        pass


def send_port_state(port_idx, device_type):
    send_app_data(ustruct.pack("<BBB", PKT_PORT_STATE, port_idx, device_type))


def send_motor_limits(port_idx, motor):
    try:
        speed, accel, torque = motor.control.limits()
        if isinstance(accel, tuple):
            accel = accel[0]
        send_app_data(
            ustruct.pack(
                "<BBhhh",
                PKT_MOTOR_LIMITS,
                port_idx,
                _clamp_i16(speed),
                _clamp_i16(accel),
                _clamp_i16(torque),
            )
        )
    except Exception:
        pass


def send_motor_state(port_idx, motor, is_busy):
    try:
        angle = _clamp_i32(motor.angle())
        speed = _clamp_i16(motor.speed())
        load = _clamp_i16(motor.load())
        flags = 0
        if motor.stalled():
            flags |= FLAG_STALLED
        if is_busy:
            flags |= FLAG_BUSY
        send_app_data(
            ustruct.pack("<BBihhB", PKT_MOTOR_STATE, port_idx, angle, speed, load, flags)
        )
        return True
    except OSError:
        return False
    except Exception:
        return True


def send_force_sensor_state(port_idx, sensor):
    try:
        force_tenths = _clamp_u8(sensor.force() * 10, 0, 100)
        dist_tenths = _clamp_u8(sensor.distance() * 10, 0, 80)
        flags = 0
        if sensor.touched():
            flags |= FLAG_FORCE_TOUCHED
        if sensor.pressed():
            flags |= FLAG_FORCE_PRESSED
        send_app_data(
            ustruct.pack(
                "<BBBBB",
                PKT_FORCE_SENSOR_STATE,
                port_idx,
                force_tenths,
                dist_tenths,
                flags,
            )
        )
        return True
    except OSError:
        return False
    except Exception:
        return True


def send_color_sensor_state(port_idx, sensor):
    try:
        hsv = sensor.hsv()
        h = _clamp_u16(hsv.h, 0, 360)
        s = _clamp_u8(hsv.s, 0, 100)
        v = _clamp_u8(hsv.v, 0, 100)
        color_code = _color_to_code(sensor.color())
        refl = _clamp_u8(sensor.reflection(), 0, 100)
        send_app_data(
            ustruct.pack(
                "<BBHBBBB",
                PKT_COLOR_SENSOR_STATE,
                port_idx,
                h,
                s,
                v,
                refl,
                color_code,
            )
        )
        return True
    except OSError:
        return False
    except Exception:
        return True


def send_ultrasonic_sensor_state(port_idx, sensor):
    try:
        dist_mm = _clamp_u16(sensor.distance(), 0, 2000)
        send_app_data(
            ustruct.pack(
                "<BBHB",
                PKT_ULTRASONIC_SENSOR_STATE,
                port_idx,
                dist_mm,
                0,
            )
        )
        return True
    except OSError:
        return False
    except Exception:
        return True


def send_color_distance_sensor_state(port_idx, sensor):
    try:
        hsv = sensor.hsv()
        h = _clamp_u16(hsv.h, 0, 360)
        s = _clamp_u8(hsv.s, 0, 100)
        v = _clamp_u8(hsv.v, 0, 100)
        color_code = _color_to_code(sensor.color())
        refl = _clamp_u8(sensor.reflection(), 0, 100)
        dist_pct = _clamp_u8(sensor.distance(), 0, 100)
        send_app_data(
            ustruct.pack(
                "<BBHBBBBB",
                PKT_COLOR_DISTANCE_SENSOR_STATE,
                port_idx,
                h,
                s,
                v,
                refl,
                dist_pct,
                color_code,
            )
        )
        return True
    except OSError:
        return False
    except Exception:
        return True


def main():
    hub, hub_type, ports = _init_hub()
    devices, device_types = _probe_ports(ports)
    active_seq = [0] * len(ports)
    stall_tasks = [None] * len(ports)

    # Boot manifest & initial static/slow telemetry
    send_hello(hub_type, device_types)
    send_battery(hub)
    for idx, dev in enumerate(devices):
        if device_types[idx] == DEV_MOTOR and dev is not None:
            send_motor_limits(idx, dev)

    poller = uselect.poll()
    poller.register(stdin, uselect.POLLIN)

    rx_buf = bytearray()
    watch = StopWatch()
    last_rx_ms = watch.time()
    last_hot_ms = 0
    last_sensor_ms = 0
    last_port_scan_ms = 0
    scan_port_idx = 0
    last_battery_ms = 0
    watchdog_tripped = False

    def restore_stall_torque(port_idx, st):
        if st is not None and st[3] is not None:
            dev = devices[port_idx]
            if dev is not None and device_types[port_idx] == DEV_MOTOR:
                try:
                    dev.control.limits(torque=st[3])
                except Exception:
                    pass

    def preempt_port(port_idx):
        prev = active_seq[port_idx]
        st = stall_tasks[port_idx]
        stall_tasks[port_idx] = None
        restore_stall_torque(port_idx, st)
        if prev != 0:
            active_seq[port_idx] = 0
            send_ack(prev, STATUS_CANCELLED, 0)

    def clear_port(port_idx):
        if device_types[port_idx] == DEV_NONE and devices[port_idx] is None:
            return
        preempt_port(port_idx)
        devices[port_idx] = None
        device_types[port_idx] = DEV_NONE
        send_port_state(port_idx, DEV_NONE)

    def set_port_device(port_idx, dev, dtype):
        prev_type = device_types[port_idx]
        devices[port_idx] = dev
        device_types[port_idx] = dtype
        if dtype != prev_type:
            send_port_state(port_idx, dtype)
        if dtype == DEV_MOTOR and dev is not None:
            send_motor_limits(port_idx, dev)

    def ensure_device(port_idx, require_motor):
        if port_idx >= len(devices):
            return None
        dev = devices[port_idx]
        dtype = device_types[port_idx]
        if dev is not None and (not require_motor or dtype == DEV_MOTOR):
            return dev
        # Lazily probe port for hot-plugged (or re-plugged) motors
        p = ports[port_idx]
        try:
            dev = Motor(p)
            set_port_device(port_idx, dev, DEV_MOTOR)
            return dev
        except Exception:
            if not require_motor:
                try:
                    dev = DCMotor(p)
                    set_port_device(port_idx, dev, DEV_DCMOTOR)
                    return dev
                except Exception:
                    pass
        clear_port(port_idx)
        return None

    def invoke_device(port_idx, require_motor, fn):
        dev = ensure_device(port_idx, require_motor)
        if dev is None:
            return False
        try:
            fn(dev)
            return True
        except OSError:
            # Device may have been unplugged and re-plugged; re-probe once
            devices[port_idx] = None
            dev = ensure_device(port_idx, require_motor)
            if dev is None:
                return False
            try:
                fn(dev)
                return True
            except OSError:
                clear_port(port_idx)
                return False

    def handle_frame(seq, opcode, payload):
        nonlocal last_rx_ms, watchdog_tripped
        last_rx_ms = watch.time()
        watchdog_tripped = False

        if opcode == OP_PING:
            return

        if opcode == OP_SHUTDOWN:
            send_ack(seq, STATUS_ACK, 0)
            hub.system.shutdown()
            return

        if opcode == OP_LIGHT_ON:
            if len(payload) < 4:
                send_ack(seq, STATUS_ERR, 1)
                return
            h, s, v = ustruct.unpack("<HBB", payload)
            hub.light.on(Color(h, s, v))
            send_ack(seq, STATUS_ACK, 0)
            return

        if opcode == OP_LIGHT_OFF:
            hub.light.off()
            send_ack(seq, STATUS_ACK, 0)
            return

        if opcode == OP_MOTOR_RUN:
            if len(payload) < 3:
                send_ack(seq, STATUS_ERR, 1)
                return
            port_idx, speed = ustruct.unpack("<Bh", payload)
            if port_idx >= len(devices):
                send_ack(seq, STATUS_ERR, 2)
                return
            preempt_port(port_idx)
            if not invoke_device(port_idx, True, lambda d: d.run(speed)):
                send_ack(seq, STATUS_ERR, 2)
                return
            send_ack(seq, STATUS_ACK, 0)
            return

        if opcode == OP_MOTOR_DC:
            if len(payload) < 2:
                send_ack(seq, STATUS_ERR, 1)
                return
            port_idx, duty = ustruct.unpack("<Bb", payload)
            if port_idx >= len(devices):
                send_ack(seq, STATUS_ERR, 2)
                return
            preempt_port(port_idx)
            if not invoke_device(port_idx, False, lambda d: d.dc(duty)):
                send_ack(seq, STATUS_ERR, 2)
                return
            send_ack(seq, STATUS_ACK, 0)
            return

        if opcode == OP_MOTOR_STOP:
            if len(payload) < 2:
                send_ack(seq, STATUS_ERR, 1)
                return
            port_idx, mode = ustruct.unpack("<BB", payload)
            if port_idx >= len(devices):
                send_ack(seq, STATUS_ERR, 2)
                return
            preempt_port(port_idx)

            def _do_stop(dev):
                if mode == 0:
                    dev.stop()
                elif mode == 2 and device_types[port_idx] == DEV_MOTOR:
                    dev.hold()
                else:
                    dev.brake()

            if not invoke_device(port_idx, False, _do_stop):
                send_ack(seq, STATUS_ERR, 2)
                return
            send_ack(seq, STATUS_ACK, 0)
            return

        if opcode == OP_MOTOR_RUN_ANGLE:
            if len(payload) < 8:
                send_ack(seq, STATUS_ERR, 1)
                return
            port_idx, speed, angle, then_mode = ustruct.unpack("<BhiB", payload)
            if port_idx >= len(devices):
                send_ack(seq, STATUS_ERR, 2)
                return
            preempt_port(port_idx)
            then_stop = STOP_MODES[then_mode] if then_mode < 3 else Stop.HOLD
            if not invoke_device(
                port_idx,
                True,
                lambda d: d.run_angle(speed, angle, then=then_stop, wait=False),
            ):
                send_ack(seq, STATUS_ERR, 2)
                return
            active_seq[port_idx] = seq
            send_ack(seq, STATUS_ACK, 0)
            return

        if opcode == OP_MOTOR_RESET_ANGLE:
            if len(payload) < 5:
                send_ack(seq, STATUS_ERR, 1)
                return
            port_idx, angle = ustruct.unpack("<Bi", payload)
            if port_idx >= len(devices):
                send_ack(seq, STATUS_ERR, 2)
                return
            if not invoke_device(port_idx, True, lambda d: d.reset_angle(angle)):
                send_ack(seq, STATUS_ERR, 2)
                return
            send_ack(seq, STATUS_ACK, 0)
            return

        if opcode == OP_MOTOR_TRACK_TARGET:
            if len(payload) < 5:
                send_ack(seq, STATUS_ERR, 1)
                return
            port_idx, target_angle = ustruct.unpack("<Bi", payload)
            if port_idx >= len(devices):
                send_ack(seq, STATUS_ERR, 2)
                return
            preempt_port(port_idx)
            if not invoke_device(port_idx, True, lambda d: d.track_target(target_angle)):
                send_ack(seq, STATUS_ERR, 2)
                return
            send_ack(seq, STATUS_ACK, 0)
            return

        if opcode == OP_MOTOR_RUN_TARGET:
            if len(payload) < 8:
                send_ack(seq, STATUS_ERR, 1)
                return
            port_idx, speed, target_angle, then_mode = ustruct.unpack("<BhiB", payload)
            if port_idx >= len(devices):
                send_ack(seq, STATUS_ERR, 2)
                return
            preempt_port(port_idx)
            then_stop = STOP_MODES[then_mode] if then_mode < 3 else Stop.HOLD
            if not invoke_device(
                port_idx,
                True,
                lambda d: d.run_target(speed, target_angle, then=then_stop, wait=False),
            ):
                send_ack(seq, STATUS_ERR, 2)
                return
            active_seq[port_idx] = seq
            send_ack(seq, STATUS_ACK, 0)
            return

        if opcode == OP_MOTOR_RUN_UNTIL_STALLED:
            if len(payload) < 5:
                send_ack(seq, STATUS_ERR, 1)
                return
            port_idx, speed, then_mode, duty_limit = ustruct.unpack("<BhBB", payload)
            if port_idx >= len(devices):
                send_ack(seq, STATUS_ERR, 2)
                return
            preempt_port(port_idx)
            orig_torque_box = [None]

            def _start_stall(d):
                if 0 < duty_limit < 100:
                    _, _, orig_torque = d.control.limits()
                    limited = (orig_torque * duty_limit) // 100
                    if limited < 1:
                        limited = 1
                    d.control.limits(torque=limited)
                    orig_torque_box[0] = orig_torque
                try:
                    d.run(speed)
                except Exception:
                    if orig_torque_box[0] is not None:
                        try:
                            d.control.limits(torque=orig_torque_box[0])
                        except Exception:
                            pass
                        orig_torque_box[0] = None
                    raise

            if not invoke_device(port_idx, True, _start_stall):
                send_ack(seq, STATUS_ERR, 2)
                return
            now_ms = watch.time()
            active_seq[port_idx] = seq
            stall_tasks[port_idx] = (
                then_mode,
                now_ms + 150,
                now_ms + 4000,
                orig_torque_box[0],
            )
            send_ack(seq, STATUS_ACK, 0)
            return

        send_ack(seq, STATUS_ERR, 3)

    while True:
        # 1. Drain available stdin bytes non-blockingly
        while poller.poll(0):
            chunk = stdin.buffer.read(1)
            if not chunk:
                break
            rx_buf.extend(chunk)

        # 2. Parse complete frames, resyncing to 0xAA on drift
        while len(rx_buf) > 0:
            if rx_buf[0] != FRAME_SYNC:
                idx = rx_buf.find(b"\xaa")
                if idx == -1:
                    rx_buf = bytearray()
                    break
                rx_buf = rx_buf[idx:]

            if len(rx_buf) < 4:
                break

            seq = rx_buf[1]
            opcode = rx_buf[2]
            plen = rx_buf[3]
            total = 4 + plen
            if len(rx_buf) < total:
                break

            payload = bytes(rx_buf[4:total])
            rx_buf = rx_buf[total:]
            handle_frame(seq, opcode, payload)

        now = watch.time()

        # 3. Check active motor run_angle / run_target / run_until_stalled completions
        for idx, seq in enumerate(active_seq):
            if seq != 0 and device_types[idx] == DEV_MOTOR:
                dev = devices[idx]
                if dev is None:
                    clear_port(idx)
                    continue
                st = stall_tasks[idx]
                try:
                    if st is not None:
                        then_mode, ready_ms, timeout_ms, _orig_torque = st
                        if now >= timeout_ms or (now >= ready_ms and dev.stalled()):
                            stall_tasks[idx] = None
                            active_seq[idx] = 0
                            restore_stall_torque(idx, st)
                            if then_mode == 0:
                                dev.stop()
                            elif then_mode == 2:
                                dev.hold()
                            else:
                                dev.brake()
                            send_ack(seq, STATUS_DONE, 0)
                    elif dev.done():
                        active_seq[idx] = 0
                        send_ack(seq, STATUS_DONE, 0)
                except OSError:
                    clear_port(idx)

        # 4. Dead-man's switch watchdog
        if not watchdog_tripped and (now - last_rx_ms) > WATCHDOG_TIMEOUT_MS:
            watchdog_tripped = True
            for idx, dev in enumerate(devices):
                if dev is not None and (
                    device_types[idx] == DEV_MOTOR or device_types[idx] == DEV_DCMOTOR
                ):
                    preempt_port(idx)
                    try:
                        dev.brake()
                    except Exception:
                        pass
            send_app_data(ustruct.pack("<B", PKT_WATCHDOG))

        # 5. Hot telemetry (20 Hz / 50 ms)
        if (now - last_hot_ms) >= 50:
            last_hot_ms = now
            send_imu(hub)
            for idx, dev in enumerate(devices):
                if dev is None:
                    continue
                dtype = device_types[idx]
                ok = True
                if dtype == DEV_MOTOR:
                    ok = send_motor_state(idx, dev, active_seq[idx] != 0)
                elif dtype == DEV_FORCE_SENSOR:
                    ok = send_force_sensor_state(idx, dev)
                elif dtype == DEV_ULTRASONIC_SENSOR:
                    ok = send_ultrasonic_sensor_state(idx, dev)
                if not ok:
                    clear_port(idx)

        # 5b. Optical sensor telemetry (10 Hz / 100 ms to avoid mode-switch overhead)
        if (now - last_sensor_ms) >= 100:
            last_sensor_ms = now
            for idx, dev in enumerate(devices):
                if dev is None:
                    continue
                dtype = device_types[idx]
                ok = True
                if dtype == DEV_COLOR_SENSOR:
                    ok = send_color_sensor_state(idx, dev)
                elif dtype == DEV_COLOR_DISTANCE_SENSOR:
                    ok = send_color_distance_sensor_state(idx, dev)
                if not ok:
                    clear_port(idx)

        # 5c. Round-robin hot-plug scan on empty ports (one port per 200 ms)
        if len(ports) > 0 and (now - last_port_scan_ms) >= 200:
            last_port_scan_ms = now
            for _ in range(len(ports)):
                idx = scan_port_idx
                scan_port_idx = (scan_port_idx + 1) % len(ports)
                if devices[idx] is None:
                    dev, dtype = _probe_port(ports[idx])
                    if dev is not None:
                        set_port_device(idx, dev, dtype)
                    break

        # 6. Slow telemetry (20 s)
        if (now - last_battery_ms) >= 20000:
            last_battery_ms = now
            send_battery(hub)

        wait(10)


main()
