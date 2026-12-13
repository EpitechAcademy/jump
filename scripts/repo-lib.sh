# Where Jump lives on GitHub, for every script that calls `gh`.
#
# Sourced, never run. The repository's name used to be a default repeated in
# each script, and when the organisation was renamed (Manta-Epitech-Academy to
# EpitechAcademy) GitHub's redirects covered some calls and not others: project
# lookups answered `unknown owner type` and pull request creation `Head sha
# can't be blank`, so `Board sync` went red on every pull request from
# 10/12/2026 and start-work / finish-work stopped half-way (#579). A rename is
# now one line here.
#
# Both stay overridable from the environment, for a fork or a test repository.

JUMP_REPO="${JUMP_REPO:-EpitechAcademy/jump}"
# The board belongs to the organisation that owns the repository, so overriding
# JUMP_REPO alone moves the board too: set JUMP_PROJECT_OWNER as well to keep
# the organisation's.
JUMP_PROJECT_OWNER="${JUMP_PROJECT_OWNER:-${JUMP_REPO%%/*}}"
