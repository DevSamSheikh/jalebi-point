import type { TranslationKey } from "@/lib/i18n";

/**
 * Server actions return short English messages. This maps the ones a user can
 * actually see onto dictionary keys so the toast/dialog follows the UI language.
 */
const MESSAGE_KEYS: Record<string, TranslationKey> = {
  "Product added.": "server.productAdded",
  "Product updated.": "server.productUpdated",
  "Product deleted.": "server.productDeleted",
  "Product activated.": "server.productActivated",
  "Product deactivated.": "server.productDeactivated",
  "That product no longer exists.": "server.productMissing",
  "That product is not valid.": "server.productInvalid",
  "Enter a product name.": "server.productNameRequired",
  "Product names must be 100 characters or fewer.": "server.productNameTooLong",
  "Urdu names must be 100 characters or fewer.": "server.productNameUrTooLong",
  "Enter a price greater than 0.": "server.priceRequired",
  "That price is too large.": "server.priceTooLarge",
  "Price must be 1 or more.": "server.priceRequired",
  "Choose Per Kg or Per Plate.": "server.priceTypeRequired",
  "A product with this name already exists.": "server.productDuplicate",
  "The products table is not set up yet. Run the Supabase migration, then try again.":
    "server.productsTableMissing",
  "Your session cannot change products. Sign in again.": "server.signedOut",
  "Something went wrong with Supabase. Please try again.":
    "server.supabaseError",
  "You need to sign in again before saving products.": "server.signedOut",
  "You need to sign in again before changing products.": "server.signedOut",
  "You need to sign in again before deleting products.": "server.signedOut",
  "That status is not valid.": "server.productInvalid",
  "Order marked as served.": "server.orderServed",
  "Order cancelled.": "server.orderCancelled",
  "This order was already handled. Check the latest status.":
    "server.orderHandled",
  "That order is not valid.": "server.orderInvalid",
  "That order status is not valid.": "server.orderInvalid",
  "Add at least one item before generating a token.": "server.orderNoItems",
  "You need to sign in again before creating an order.": "server.signedOut",
  "You need to sign in again before updating orders.": "server.signedOut",
  "Your session cannot create orders. Sign in again.": "server.signedOut",
  "Something went wrong while saving the order. Please try again.":
    "server.orderFailed",
  "The shop tables are not set up yet. Run the Supabase migration, then try again.":
    "server.shopTablesMissing",
  "The create_order database function is missing. Run the Supabase migration again.":
    "server.orderFailed",
  "A future date cannot be closed.": "server.closingFuture",
  "Opening cash must be zero or more.": "server.closingOpeningCash",
  "Counted cash must be zero or more.": "server.closingCountedCash",
  "Could not read this day's totals. Please try again.": "server.closingTotals",
  "Could not save the closing. Please try again.":
    "server.closingSaveFailed",
  "The daily_closings table does not exist yet. Run the Supabase migration, then try again.":
    "server.closingTableMissing",
  "Title must be between 1 and 100 characters.": "server.expenseTitleInvalid",
  "Category must be between 1 and 50 characters.":
    "server.expenseCategoryInvalid",
  "Amount must be greater than 0.": "server.expenseAmountInvalid",
  "Invalid date.": "server.expenseDateInvalid",
  "Failed to create expense. Please try again.": "server.expenseCreateFailed",
  "Failed to update expense. Please try again.": "server.expenseUpdateFailed",
  "Failed to delete expense. Please try again.": "server.expenseDeleteFailed",
  "Shop settings saved.": "server.settingsSaved",
  "Password updated.": "server.passwordChanged",
  "The products table does not exist yet. Run the Supabase migration, then refresh this page.":
    "server.productsTableRefresh",
  "Could not load products from Supabase. Check your connection and try again.":
    "server.productsLoadFailed",
  "The orders table is not set up yet. Run the Supabase migration, then refresh this page.":
    "server.ordersTableRefresh",
  "Could not load orders from Supabase. Check your connection and try again.":
    "server.ordersLoadFailed",
  "Enter your email and password.": "server.loginRequired",
  "This owner account has not been confirmed yet. Confirm it in Supabase, then try again.":
    "server.loginNotConfirmed",
  "The email or password is incorrect.": "server.loginInvalid",
  "Unable to sign in. Please try again.": "server.loginFailed",
  "Supabase could not be reached. Check the environment variables and try again.":
    "server.loginUnreachable",
};

export function translateServerMessage(
  message: string,
  t: (key: TranslationKey) => string,
) {
  const key = MESSAGE_KEYS[message.trim()];

  return key ? t(key) : message;
}
