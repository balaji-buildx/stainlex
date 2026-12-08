class Thing:
    size: int

    def grow(self, by: int = 1) -> "Thing":
        return self


def make_thing() -> Thing:
    return Thing()
