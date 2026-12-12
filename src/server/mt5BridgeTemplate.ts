export const MT5_BRIDGE_AGENT_PY = `"""
Kestrel Desk — Local MetaTrader 5 Terminal Bridge Agent
Run this on your Windows PC or MT5 VPS to stream live MT5 Terminal data & ticks into Kestrel Desk.
The agent automatically initializes the configured MT5 terminal when it starts.

Install dependencies:
    pip install MetaTrader5 fastapi uvicorn pandas pydantic python-dotenv

Run:
    python mt5_bridge_agent.py

Set MT5_BRIDGE_TOKEN to the same secret used by the Cloudflare Worker.
For remote access, use Cloudflare Tunnel instead of opening a router port.
"""

import os
import hmac
from contextlib import asynccontextmanager
from typing import Optional
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
import MetaTrader5 as mt5
import pandas as pd
import uvicorn

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

app = FastAPI(title="Kestrel Desk MT5 Bridge", version="1.1.0")

@app.middleware("http")
async def require_bridge_token(request: Request, call_next):
    expected = os.getenv("MT5_BRIDGE_TOKEN", "").strip()
    authorization = request.headers.get("authorization", "")
    scheme, separator, supplied = authorization.partition(" ")
    if (
        not expected
        or not separator
        or scheme.lower() != "bearer"
        or not hmac.compare_digest(supplied.strip(), expected)
    ):
        return JSONResponse(status_code=401, content={"detail": "Unauthorized."})
    return await call_next(request)

TF_MAP = {
    "M1": mt5.TIMEFRAME_M1,
    "M5": mt5.TIMEFRAME_M5,
    "M15": mt5.TIMEFRAME_M15,
    "H1": mt5.TIMEFRAME_H1,
    "H4": mt5.TIMEFRAME_H4,
    "D1": mt5.TIMEFRAME_D1,
    "W1": mt5.TIMEFRAME_W1,
}

DEFAULT_MT5_PATH = os.getenv("MT5_TERMINAL_PATH", "").strip()
DEFAULT_MT5_SUFFIX = os.getenv("MT5_SYMBOL_SUFFIX", "").strip()


def initialize_mt5(
    terminal_path: str = "",
    login: Optional[int] = None,
    password: Optional[str] = None,
    server: Optional[str] = None,
):
    resolved_path = (terminal_path or DEFAULT_MT5_PATH).strip()
    terminal = mt5.terminal_info()
    if terminal is not None and terminal.connected:
        expected_paths = (
            {
                os.path.normcase(os.path.abspath(resolved_path)),
                os.path.normcase(os.path.abspath(os.path.dirname(resolved_path))),
            }
            if resolved_path
            else set()
        )
        actual_dir = os.path.normcase(os.path.abspath(terminal.path)) if getattr(terminal, "path", "") else ""
        account = mt5.account_info()
        account_matches = not login or (
            account is not None and account.login == login and account.server == server
        )
        if (not expected_paths or actual_dir in expected_paths) and account_matches:
            return terminal
        mt5.shutdown()

    connection_args = {"path": resolved_path} if resolved_path else {}
    if login and password and server:
        connection_args.update({"login": login, "password": password, "server": server})

    if not mt5.initialize(**connection_args):
        path_error = mt5.last_error()
        if resolved_path:
            connection_args.pop("path", None)
            if mt5.initialize(**connection_args):
                terminal = mt5.terminal_info()
                if terminal is not None and terminal.connected:
                    return terminal
        raise HTTPException(
            status_code=503,
            detail=f"MT5 initialize failed: {path_error}; fallback: {mt5.last_error()}",
        )

    terminal = mt5.terminal_info()
    if terminal is None or not terminal.connected:
        raise HTTPException(status_code=503, detail="MT5 terminal is not connected to a broker account.")
    return terminal


@asynccontextmanager
async def lifespan(_: FastAPI):
    try:
        terminal = initialize_mt5()
    except HTTPException as error:
        print(f"MT5 auto-connect failed: {error.detail}", flush=True)
    else:
        print(f"MT5 auto-connected: {terminal.name}", flush=True)
    yield


app.router.lifespan_context = lifespan


class ConnectRequest(BaseModel):
    terminal_path: str = ""
    login: Optional[int] = None
    password: Optional[str] = None
    server: Optional[str] = None


def ensure_mt5(terminal_path: Optional[str] = None):
    initialize_mt5(terminal_path or "")


def normalize_symbol_suffix(symbol: str, suffix: str) -> str:
    effective_suffix = (suffix or DEFAULT_MT5_SUFFIX).strip()
    if effective_suffix[:len(symbol)].casefold() == symbol.casefold():
        return effective_suffix[len(symbol):]
    return effective_suffix


@app.get("/health")
def health():
    terminal = mt5.terminal_info()
    return {
        "status": "ok",
        "terminalConnected": bool(terminal and terminal.connected),
        "terminalName": terminal.name if terminal else "",
        "defaultTerminalPath": DEFAULT_MT5_PATH,
    }


@app.post("/mt5/connect")
def connect_mt5(req: ConnectRequest):
    resolved_path = (req.terminal_path or DEFAULT_MT5_PATH).strip()
    term = initialize_mt5(resolved_path, req.login, req.password, req.server)
    acc = mt5.account_info()
    return {
        "connected": True,
        "terminalPath": resolved_path,
        "terminalName": term.name if term else "MetaTrader 5",
        "terminalBuild": term.build if term else 0,
        "company": term.company if term else "",
        "accountLogin": acc.login if acc else 0,
        "accountServer": acc.server if acc else "",
        "balance": acc.balance if acc else 0.0,
        "equity": acc.equity if acc else 0.0,
        "currency": acc.currency if acc else "USD",
    }


@app.get("/mt5/market/{symbol}")
def get_market(symbol: str, timeframe: str = "M15", bars: int = 140, terminal_path: str = "", suffix: str = ""):
    ensure_mt5(terminal_path)
    effective_suffix = normalize_symbol_suffix(symbol, suffix)
    mt5_symbol = f"{symbol}{effective_suffix}"
    if not mt5.symbol_select(mt5_symbol, True):
        raise HTTPException(status_code=404, detail=f"Symbol {mt5_symbol} not found in MT5 Market Watch.")

    tf = TF_MAP.get(timeframe, mt5.TIMEFRAME_M15)
    rates = mt5.copy_rates_from_pos(mt5_symbol, tf, 0, bars)
    if rates is None or len(rates) == 0:
        raise HTTPException(status_code=404, detail=f"No candle history returned for {mt5_symbol}.")

    tick = mt5.symbol_info_tick(mt5_symbol)
    info = mt5.symbol_info(mt5_symbol)
    df = pd.DataFrame(rates)
    candles = [
        {
            "time": int(row["time"]),
            "open": float(row["open"]),
            "high": float(row["high"]),
            "low": float(row["low"]),
            "close": float(row["close"]),
            "volume": int(row["tick_volume"]),
        }
        for _, row in df.iterrows()
    ]

    return {
        "symbol": symbol,
        "mt5Symbol": mt5_symbol,
        "timeframe": timeframe,
        "digits": int(info.digits) if info else 2,
        "point": float(info.point) if info else 0.01,
        "bid": float(tick.bid) if tick else candles[-1]["close"],
        "ask": float(tick.ask) if tick else candles[-1]["close"],
        "candles": candles,
    }


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8765)
`;
