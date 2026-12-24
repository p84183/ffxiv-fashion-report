"""Write a JSON file atomically, so a run killed mid-write never leaves a half-written state file."""
import json
import os


def save(path, data, **dump_kw):
    tmp = f'{path}.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, **dump_kw)
    os.replace(tmp, path)
