# Crowd Pleasers

## Product brief

* Crowd Pleasers is an app for meal planning and feedback from your household on what they like best  
* Core entities:  
  * Dishes: a recipe or description of food that you make  
  * Cooks: each time you cook or prepare a recipe  
  * Users: people using this app, either as meal planners, household members, or guest raters. 

## Implementation notes

* MVP is a web app.  Expect meal rating primarily to be done on mobile web, but meal planning to be done on desktop.  App should switch seamlessly between the two views  
* This is intended right now as a single-family app.  We do not need to worry strongly about security.  It will eventually be deployed on cloudflare with account locking (except for guest rating, which is gated by time availability). 

## Users

* Used within a single household, high-trust environment.  No passwords, emails, or other auth (there is a separate user ID to disambiguate in case of name collisions).  Anyone can claim to be anyone.  
* Household members  
  * Access to plan, rate, view summaries, and add recipes  
  * Access to edit   
  * Freeform notes for preferences and allergies  
  * These users are by default present and able to rate  
* Guests:  
  * Access to rate \+ view summaries of today’s cooks only.  Access granted via QR code or link sharing.  They can rate any cooks for that day until 3am local time the following day.    
  * Household members can add notes on preferences and allergies for guests.   
* In a “manage” flow, can promote guests to household members

## Core flows

**Plan meals**

* Next 7 days shown by default, though you can do “show more” to see dates further out  
* Search existing dishes  
  * If dish not found, option to add a dish (only title required, OK to add in link or other if needed)  
* Add a dish to a given day (for now, do not distinguish between meals)  
  


**After the meal**

* Day-of, the cooks for that day open up for ratings and additional details  
* Prompt to add your rating  
  * “I made it” checkmark to claim cooking responsibility (OK if more than one person marks themselves as the maker)  
  * Photo  
  * Rating  
  * Comments  
* “Rate as…” (1-5 stars)  
  * To add in ratings for kids, or for adults who don’t want to use the app  
  * Can switch who you’re acting as in context of a review to add ratings and notes for them (alternatively \- maybe all household members ratings are on a single page, so no switching is needed?)  
  * Only household members can do this, not guests  
* View the results  
  * On the planning page, it automatically switches to summary view after a meal’s day arrives  
  * Shows summary of ratings by default  
  * Click to see rating details (who rated what \+ their comments, attributed to their name)

**Add dishes**

* The only required field is name  
* Optional fields:  
  * Photos (pull from website if available)  
  * Link  
  * Cookbook (title \+ page)  
  * Recipe (text \- no specific structure)  
  * Notes  
* Ratings and comments for each cook are automatically added to that dish’s details.  
  * Cooked X times  
  * Last cooked DATE  
  * Comments and ratings summary for each cook, eg “came out dry” or “needed more salt”  
* Mark as  
  * Keeper \- beloved by all  
  * Special occasion \- came out great, but it’s a pain in the ass  
  * Retired \- let’s not make this again

## Future ideas

* Push notifications / reminders to rate \- requires some sort of   
* Calendar feed so that your upcoming meals can be viewed on Google Calendar or similar  
* Quick adding recipes to the app via native “share to” or an “import recipe from link” flow  
* Get Ideas tab  \- for meal planners to get inspiration as they meal plan  
  * Carousels  
    * Most popular  
    * Old favorites \- well-rated, but haven’t been made in a while  
    * Never made \- recipes to try out for the first time  
    * Needs some work \- not marked as retired, but low ratings  
  * Search  
    * Filter by tag, prep time, name, etc  
* Allow other households (this would require a proper authentication flow, etc.  For right now, just make sure the data model and other architecture doesn’t disallow adding another household)

## Test data to use

Users:

* Household:  
  * Penny  
  * Theo (tree nut allergy)  
  * Hana  
* Guests  
  * Kayla (dairy and gluten intolerant)  
  * 

Recipes (OK to add more too)

* [https\://smittenkitchen.com/2010/01/black-bean-soup-toasted-cumin-seed-crema/](https://smittenkitchen.com/2010/01/black-bean-soup-toasted-cumin-seed-crema/)  
* [https\://www\.seriouseats.com/classic-risotto-recipe-8347844](https://www.seriouseats.com/classic-risotto-recipe-8347844)  
* [https\://smittenkitchen.com/2010/04/new-york-cheesecake/](https://smittenkitchen.com/2010/04/new-york-cheesecake/)  
  * Note: scale down by 80% \- use 10” springform, cook time with bain-marie is about 30 minutes  
* https\://smittenkitchen.com/2013/08/burst-tomato-galette-with-corn-and-zucchini/  
* Hamburgers  
* Grilled chicken thighs  
* Ravioli

