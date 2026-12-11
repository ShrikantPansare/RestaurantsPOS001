import re

def generate_prefix(name: str):
    words = re.findall(r"[A-Za-z0-9]+", name)

    if not words:
        raise ValueError("Invalid restaurant name")

    if len(words) == 1:
        return words[0][:3].upper()

    return "".join(word[0] for word in words).upper()