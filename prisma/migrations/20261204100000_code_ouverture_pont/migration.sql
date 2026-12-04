-- Codes à usage unique qui ouvrent le pont Android déjà connecté.

-- CreateTable
CREATE TABLE "PontLoginCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PontLoginCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PontLoginCode_codeHash_key" ON "PontLoginCode"("codeHash");

-- CreateIndex
CREATE INDEX "PontLoginCode_userId_idx" ON "PontLoginCode"("userId");

-- AddForeignKey
ALTER TABLE "PontLoginCode" ADD CONSTRAINT "PontLoginCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
