const adjustSaldo = async (conn, aplikasi, deltaNominal) => {
  if (!aplikasi || !Number.isFinite(Number(deltaNominal))) return;
  await conn.query(
    `INSERT INTO saldo (tanggal, aplikasi, saldo)
     VALUES (CURDATE(), ?, ?)
     ON DUPLICATE KEY UPDATE saldo = saldo + VALUES(saldo)`,
    [aplikasi, Number(deltaNominal)]
  );
};

export { adjustSaldo };