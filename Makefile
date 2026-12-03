# Thin wrapper around ./bin/lab so `make <target>` works too.
LAB := ./bin/lab

.PHONY: help up up-all down status shell ui build check clean
help:       ; @$(LAB) help
up:         ; @$(LAB) up            ## start core lab (toolbox + dvwa + juiceshop)
up-all:     ; @$(LAB) up --all      ## start every target (adds webgoat + weak-target)
down:       ; @$(LAB) down          ## stop & remove the lab
status:     ; @$(LAB) status        ## show target states
shell:      ; @$(LAB) shell         ## attacker shell in the toolbox
ui:         ; @$(LAB) ui            ## launch the web control panel
build:      ; @$(LAB) build         ## (re)build toolbox & target images
check:      ; @$(LAB) check         ## docker + containment safety checks
clean:      ; @$(LAB) clean         ## remove containers, networks, images
