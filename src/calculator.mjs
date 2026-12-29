class Calculator {
  value = "0";
  left = null;
  op = "";
  fresh = false;
  equation = "";
  last = null;
  unary = false;
  reset() {
    Object.assign(this, new Calculator());
  }
  number(n) {
    if (!Number.isFinite(n)) throw Error(L("超出范围","Out of range"));
    return String(+n.toPrecision(14));
  }
  press(k) {
    if (k === "AC") {
      this.reset();
      return;
    }
    if (this.value === "错误") this.reset();
    let v = Number(this.value);
    try {
      if (/^([0-9]|00|\.)$/.test(k)) {
        if (this.fresh) {
          this.value = "0";
          this.fresh = false;
          if (!this.op) {
            this.last = null;
            this.equation = "";
          }
        }
        if (k === "." && this.value.includes(".")) return;
        if (
          this.value.replace(/\D/g, "").length >= 14 ||
          this.value.includes("e")
        )
          return;
        this.value = (this.value + k).replace(/^(-?)0+(?=\d)/, "$1");
        return;
      }
      if (k === "back") {
        if (!this.fresh)
          this.value = this.value.slice(0, -1).replace(/^-?$/, "0");
        return;
      }
      if (k === "±" || k === "%") {
        if (this.fresh && this.op && !this.unary) return;
        this.value = this.number(
          k === "±"
            ? -v
            : (v / 100) * (this.op === "+" || this.op === "−" ? this.left : 1),
        );
        this.last = null;
        this.equation = "";
        this.fresh = true;
        this.unary = true;
        return;
      }
      if (!["+", "−", "×", "÷", "="].includes(k)) return;
      if (k === "=" && !this.op && this.last) {
        this.left = v;
        [this.op, v] = this.last;
      }
      if (this.op && (k === "=" || !this.fresh || this.unary)) {
        const a = this.left,
          b = v,
          o = this.op;
        if (o === "÷" && !b) throw Error(L("除数不能为零","Cannot divide by zero"));
        this.value = this.number(
          o === "+" ? a + b : o === "−" ? a - b : o === "×" ? a * b : a / b,
        );
        if (k === "=") {
          this.equation = a + " " + o + " " + b + " =";
          this.last = [o, b];
          this.left = null;
          this.op = "";
          this.fresh = true;
          this.unary = false;
          return this.equation + " " + this.value;
        }
      }
      if (k !== "=") {
        this.left = Number(this.value);
        this.op = k;
        this.equation = "";
        this.fresh = true;
        this.unary = false;
      }
    } catch (e) {
      this.reset();
      this.value = "错误";
      this.equation = e.message;
      this.fresh = true;
    }
  }
}
