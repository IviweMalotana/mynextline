Feature: Search suggested responses on the Playbook page
  As a sales rep
  I want to search my playbook's suggested responses
  So that I can find the right words quickly without scrolling

  Scenario: The search box is visible and explained in plain language
    Given I am signed in and open the Playbook page
    Then I see a search box at the top labelled "Search suggested responses"
    And I see a note that searching only changes what I see

  Scenario: Typing narrows the list, ignoring capitalisation and partial words
    Given my playbook suggests "Follow up next week" and "Ask directly: Do you want to move forward?"
    When I type "foll" in the search box
    Then I only see "Follow up next week"
    When I replace it with "FOLLOW UP"
    Then I still only see "Follow up next week"

  Scenario: No match shows a friendly message
    Given my playbook suggests "Follow up next week"
    When I type "zzzz" in the search box
    Then the suggested responses list is empty
    And I see "Nothing matches "zzzz". Try different words, or clear the search to see all suggested responses again."

  Scenario: Clearing the search restores the full list
    Given I have typed "foll" in the search box
    When I clear the search box
    Then I see all of my playbook's suggested responses again

  Scenario: Searching does not change anything that is saved
    Given another user has their own playbook
    When I search for "foll"
    Then my playbook text is unchanged and unsaved until I press Save playbook
    And the other user's playbook content is unchanged
