-- Effacement automatique des boutiques inactives depuis 5 mois : la
-- comptabilité de MoroCash (abonnements, paiements, factures, commissions)
-- survit à la boutique, détachée d'elle, avec son nom recopié.

-- DropForeignKey
ALTER TABLE "Subscription" DROP CONSTRAINT "Subscription_businessId_fkey";
ALTER TABLE "SubscriptionPayment" DROP CONSTRAINT "SubscriptionPayment_businessId_fkey";
ALTER TABLE "Invoice" DROP CONSTRAINT "Invoice_businessId_fkey";
ALTER TABLE "AffiliateCommission" DROP CONSTRAINT "AffiliateCommission_businessId_fkey";

-- AlterTable
ALTER TABLE "Subscription" ALTER COLUMN "businessId" DROP NOT NULL;
ALTER TABLE "SubscriptionPayment" ALTER COLUMN "businessId" DROP NOT NULL,
ADD COLUMN "boutiqueNom" TEXT;
ALTER TABLE "Invoice" ALTER COLUMN "businessId" DROP NOT NULL;
ALTER TABLE "AffiliateCommission" ALTER COLUMN "businessId" DROP NOT NULL,
ADD COLUMN "boutiqueNom" TEXT;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SubscriptionPayment" ADD CONSTRAINT "SubscriptionPayment_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AffiliateCommission" ADD CONSTRAINT "AffiliateCommission_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE SET NULL ON UPDATE CASCADE;
