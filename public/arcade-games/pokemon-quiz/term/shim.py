import builtins, os, sys, types


def w(s):
    sys.stdout.write(s)
    sys.stdout.flush()


def key():
    ch = sys.stdin.read(1)
    if ch == "\x03":
        raise KeyboardInterrupt
    return ch


def line(prompt=""):
    w(prompt)
    s = ""
    while (ch := key()) not in "\r\n":
        if ch == "\x7f":
            if s:
                s = s[:-1]
                w("\b \b")
        else:
            s += ch
            w(ch)
    w("\n")
    return s


class Screen:
    def erase(self):
        w("\033[2J\033[H")

    def bkgd(self, ch):
        pass

    def addstr(self, *a):
        if isinstance(a[0], int):
            w(f"\033[{a[0] + 1};{a[1] + 1}H")
            a = a[2:]
        w(f"\033[7m{a[0]}\033[0m" if len(a) > 1 and a[1] else a[0])

    def getch(self):
        ch = key()
        if ch == "\x1b" and key() == "[":
            return {"A": 259, "B": 258}.get(key(), -1)
        return ord(ch)


def wrapper(fn, *a):
    w("\033[?1049h\033[H")
    try:
        return fn(Screen(), *a)
    finally:
        w("\033[?25h\033[?1049l")


termios = types.ModuleType("termios")
termios.TCSADRAIN = 1
termios.tcgetattr = lambda fd: []
termios.tcsetattr = lambda fd, when, attrs: None
tty = types.ModuleType("tty")
tty.setraw = lambda fd, when=None: None
curses = types.ModuleType("curses")
curses.KEY_UP, curses.KEY_DOWN, curses.KEY_ENTER, curses.A_REVERSE = 259, 258, 343, 1
curses.wrapper = wrapper
curses.curs_set = lambda v: w("\033[?25h" if v else "\033[?25l")
curses.use_default_colors = lambda: None
sys.modules.update(termios=termios, tty=tty, curses=curses)
builtins.input = line
os.system = lambda cmd: w("\033[2J\033[H") or 0


def run(script, cmd):
    import js, runpy, traceback

    while True:
        js.status("running")
        try:
            runpy.run_path("/game/" + script, run_name="__main__")
        except (SystemExit, KeyboardInterrupt):
            pass
        except BaseException:
            traceback.print_exc()
        if sys.stdin.closed:
            sys.stdin = open(0, closefd=False)
        w("\n$ ")
        js.status("done")
        sys.stdin.read(1)
        w(cmd + "\n")
