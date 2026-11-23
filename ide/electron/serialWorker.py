import sys
import os
import threading
import time

try:
    import serial
except ImportError:
    sys.stderr.write("ERR: pyserial is not installed in the Python environment\n")
    sys.stderr.flush()
    sys.exit(1)

def main():
    if len(sys.argv) < 3:
        sys.stderr.write("Usage: serialWorker.py <PORT> <BAUDRATE>\n")
        sys.stderr.flush()
        sys.exit(1)

    port = sys.argv[1]
    try:
        baud = int(sys.argv[2])
    except ValueError:
        baud = 115200

    try:
        # Open port with moderate timeout
        ser = serial.Serial(
            port=port,
            baudrate=baud,
            timeout=0.05,
            write_timeout=1.0
        )
        # Configure DTR/RTS to avoid continuously holding reset
        try:
            ser.dtr = False
            ser.rts = False
        except Exception:
            pass

        ser.reset_input_buffer()
        ser.reset_output_buffer()
    except Exception as e:
        sys.stderr.write(f"ERR_OPEN: {e}\n")
        sys.stderr.flush()
        sys.exit(1)

    # Signal ready to parent Electron process
    sys.stdout.write(f"__SERIAL_READY__:{port}@{baud}\n")
    sys.stdout.flush()

    stop_event = threading.Event()

    def stdin_thread():
        while not stop_event.is_set():
            try:
                line = sys.stdin.readline()
                if not line:
                    break
                ser.write(line.encode('utf-8', errors='replace'))
                ser.flush()
            except Exception:
                break
        stop_event.set()

    writer = threading.Thread(target=stdin_thread, daemon=True)
    writer.start()

    try:
        while not stop_event.is_set():
            try:
                waiting = ser.in_waiting
                data = ser.read(waiting if waiting > 0 else 1)
                if data:
                    sys.stdout.buffer.write(data)
                    sys.stdout.buffer.flush()
            except serial.SerialException as e:
                sys.stderr.write(f"ERR_PORT_DISCONNECTED: {e}\n")
                sys.stderr.flush()
                break
            except Exception as e:
                sys.stderr.write(f"ERR_READ: {e}\n")
                sys.stderr.flush()
                break
    finally:
        stop_event.set()
        try:
            ser.close()
        except Exception:
            pass

if __name__ == '__main__':
    main()
