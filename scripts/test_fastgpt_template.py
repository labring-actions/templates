#!/usr/bin/env python3
"""Offline render/contract tests for the FastGPT inline template (requires PyYAML)."""

import argparse
import itertools
import json
from pathlib import Path
import re
import tomllib

import yaml

TEMPLATE = Path(__file__).resolve().parents[1] / "template" / "fastgpt" / "index.yaml"
EXPR = re.compile(r"\$\{\{\s*(.*?)\s*\}\}")
IF = re.compile(r"if\(inputs\.(\w+) === '(true|false)'\)")


class UniqueKeys(yaml.SafeLoader):
    def construct_mapping(self, node, deep=False):
        keys = [self.construct_object(key, deep=False) for key, _ in node.value]
        assert len(keys) == len(set(keys)), f"duplicate YAML keys near {node.start_mark}"
        return super().construct_mapping(node, deep=deep)


def render(header, body, domain, inputs):
    values = {
        **{f"inputs.{key}": val["default"] for key, val in header["spec"]["inputs"].items()},
        **{f"inputs.{key}": val for key, val in inputs.items()},
        **{f"defaults.{key}": f"fixture-{key.replace('_', '-')}"
           for key in header["spec"]["defaults"]},
        "defaults.app_name": "fastgpt-qa",
        "defaults.app_host": "web",
        "defaults.pro_host": "pro",
        "SEALOS_CLOUD_DOMAIN": domain,
        "SEALOS_NAMESPACE": "ns-qa",
        "SEALOS_CERT_SECRET_NAME": "wildcard-qa",
        "SEALOS_SERVICE_ACCOUNT": "account-qa",
    }
    active = [True]
    matched = []
    output = []
    for line in body.splitlines():
        marker = EXPR.fullmatch(line.strip())
        if marker:
            token = marker[1]
            if match := IF.fullmatch(token):
                matched.append(values[f"inputs.{match[1]}"] == match[2])
                active.append(active[-1] and matched[-1])
                continue
            if token == "else()":
                active[-1] = active[-2] and not matched[-1]
                continue
            if token == "endif()":
                matched.pop()
                active.pop()
                continue
        if active[-1]:
            output.append(EXPR.sub(lambda match: str(values[match[1]]), line))
    assert len(active) == 1
    return "\n".join(output) + "\n"


def check(rendered, domain, opts):
    docs = [x for x in yaml.load_all(rendered, Loader=UniqueKeys) if x]
    resources = {(x["kind"], x["metadata"]["name"]): x for x in docs}
    assert len(resources) == len(docs)
    names = lambda kind, suffix="": (kind, "fastgpt-qa" + suffix)
    pod = lambda suffix="": resources[names("Deployment", suffix)]["spec"]["template"]["spec"]
    env = lambda ctr: {x["name"]: x for x in ctr["env"]}
    for d in docs:
        if d["kind"] not in {"Deployment", "StatefulSet"}:
            continue
        for ctr in itertools.chain(d["spec"]["template"]["spec"].get("initContainers", ()),
                                   d["spec"]["template"]["spec"]["containers"]):
            if "env" in ctr:
                assert len(env(ctr)) == len(ctr["env"]), f"duplicate ENV in {ctr['name']}"
                assert all("value" not in x or isinstance(x["value"], str) for x in ctr["env"])
    app = pod()["containers"][0]
    assert app["image"] == "ghcr.io/labring/fastgpt:v4.18.0"
    is_on = lambda k: opts[k] == "true"
    managed = is_on("use_managed_vector_db")
    expected_host = "fastgpt-qa-postgresql-postgresql" if managed else "fastgpt-qa-vector-db"
    expected_secret = "fastgpt-qa-postgresql-conn-credential" if managed else "fastgpt-qa-vector-db"
    db_name = "postgres" if managed else "fastgpt"
    assert (names("StatefulSet", "-vector-db") in resources) == (not managed)
    assert (names("Secret", "-vector-db") in resources) == (not managed)
    assert names("Cluster", "-postgresql") in resources  # AIProxy keeps the managed database.
    aiproxy = env(pod("-aiproxy")["containers"][0])
    assert "fastgpt-qa-postgresql-postgresql" in aiproxy["SQL_DSN"]["value"]
    check_db = next(x for x in pod()["initContainers"] if x["name"] == "check-vector-db")
    assert env(check_db)["PGHOST"]["value"] == expected_host + ".ns-qa.svc"
    assert env(check_db)["PGDATABASE"]["value"] == db_name
    assert env(check_db)["PGPASSWORD"]["valueFrom"]["secretKeyRef"]["name"] == expected_secret
    for needle in ("CREATE EXTENSION IF NOT EXISTS vector", "CREATE EXTENSION IF NOT EXISTS btree_gin",
                   "USING gin", "USING hnsw", "ROLLBACK;"):
        assert needle in check_db["command"][-1]
    pro_enabled = is_on("enable_pro")
    assert (names("Deployment", "-pro") in resources) == pro_enabled
    for ctr in (app, pod("-pro")["containers"][0]) if pro_enabled else (app,):
        assert f"@{expected_host}.ns-qa.svc:5432/{db_name}" in env(ctr)["PG_URL"]["value"]
        assert env(ctr)["PG_PASSWORD"]["valueFrom"]["secretKeyRef"]["name"] == expected_secret
    assert ("PRO_URL" in env(app)) == pro_enabled
    if pro_enabled:
        pro = pod("-pro")["containers"][0]
        assert pro["image"] == "ghcr.io/labring/fastgpt-pro:v4.18.0-cbf67b81"
        assert env(pro)["TEAM_MODE"]["value"] == opts["pro_team_mode"]
        assert env(pro)["EXTERNAL_USER_SYSTEM_BASE_URL"]["value"] == opts["pro_external_user_system_url"]
    cfg = resources[names("ConfigMap")]["data"]["defaultConfig.json"]
    assert "fixture-" not in cfg  # No credentials in the bootstrap ConfigMap.
    assert any(x["mountPath"] == "/app/projects/app/defaultConfig.json" and x["readOnly"]
               for x in app["volumeMounts"])
    bootstrap = json.loads(cfg)
    assert bootstrap["site"]["publicUrl"] == f"https://web.{domain}"
    assert bootstrap["subservice"]["mcp"]["sseProxyUrl"] == f"https://web-mcp-server.{domain}"
    mcp_ingress = resources[names("Ingress", "-mcp-server")]["spec"]
    assert mcp_ingress["tls"][0]["hosts"] == [mcp_ingress["rules"][0]["host"]]
    s3 = is_on("install_s3")
    assert (names("StatefulSet", "-s3") in resources) == s3
    ep = env(app)["STORAGE_S3_ENDPOINT"]["value"]
    assert ("fastgpt-qa-s3." in ep) == s3
    skills = is_on("enable_skills")
    assert (names("Deployment", "-opensandbox-server") in resources) == skills
    assert ("AGENT_SANDBOX_OPENSANDBOX_RUNTIME" in env(app)) == skills
    if skills:
        assert env(app)["AGENT_SANDBOX_OPENSANDBOX_RUNTIME"]["value"] == "kubernetes"
        assert env(app)["AGENT_SANDBOX_OPENSANDBOX_VOLUME_NAME_PREFIX"]["value"] == "fastgpt-session"
        sb = resources[names("ConfigMap", "-opensandbox-server-config")]["data"]
        config = tomllib.loads(sb["config.toml"])
        assert "api_key" not in config["server"]
        assert config["kubernetes"]["workload_provider"] == "batchsandbox"
        assert config["runtime"]["execd_image"] == "opensandbox/execd:release-1.2.1"
        assert config["egress"]["image"] == "opensandbox/egress:release-1.2.1"
        assert env(pod("-opensandbox-server")["containers"][0])["OPENSANDBOX_SERVER_API_KEY"][
            "valueFrom"]["secretKeyRef"]["name"] == "fastgpt-qa-opensandbox-server"
    return docs


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--fixtures", type=Path, help="also write deterministic synthetic manifests")
    args = parser.parse_args()
    head, body = TEMPLATE.read_text().split("\n---\n", 1)
    header = yaml.load(head, Loader=UniqueKeys)
    assert header["metadata"]["name"] == "fastgpt"
    assert header["spec"]["inputs"]["use_managed_vector_db"]["default"] == "false"
    count = 0
    flags = ("enable_pro", "enable_skills", "install_s3", "use_managed_vector_db")
    for domain in ("cloud.sealos.io", "bja.sealos.run"):
        for vals in itertools.product(("false", "true"), repeat=len(flags)):
            for mode in ("single", "multi", "sync") if vals[0] == "true" else ("single",):
                opts = dict(zip(flags, vals))
                opts.update(pro_team_mode=mode, pro_external_user_system_url=
                            "https://accounts.example.test" if mode == "sync" else "")
                rendered = render(header, body, domain, opts)
                docs = check(rendered, domain, opts)
                if args.fixtures:
                    args.fixtures.mkdir(parents=True, exist_ok=True)
                    (args.fixtures / f"case-{count:02}.yaml").write_text(yaml.safe_dump_all(docs))
                count += 1
    print(f"FastGPT template contracts passed: {count} local render cases")


if __name__ == "__main__":
    main()
